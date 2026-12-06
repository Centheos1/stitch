import type { Express } from "express";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { adminNotesSchema } from "@shared/admin-notes";
import { requireAdmin } from "./auth";
import { doc, tableName } from "./dynamo";
import { logError } from "./logging";

const key = { pk: "SETTINGS#ADMIN_NOTES", sk: "META" };

export function registerAdminNotes(app: Express) {
  const path = "/api/admin/notes";
  app.get(path, requireAdmin, async (_req, res) => {
    try {
      const { Item } = await doc.send(new GetCommand({ TableName: tableName, Key: key, ConsistentRead: true }));
      res.json(Item ? adminNotesSchema.parse(Item) : { revision: 0, notes: [] });
    } catch (error) {
      logError("Load admin notes", error);
      res.status(500).json({ message: "Could not load shared notes." });
    }
  });

  app.put(path, requireAdmin, async (req, res) => {
    const input = adminNotesSchema.safeParse(req.body);
    if (!input.success || new Set(input.data.notes.map(({ id }) => id)).size !== input.data.notes.length ||
      Buffer.byteLength(JSON.stringify(input.data.notes)) > 350_000) {
      return res.status(400).json({ message: "The notes list is invalid or too large." });
    }
    const { revision, notes } = input.data;
    const next = { revision: revision + 1, notes };
    try {
      await doc.send(new PutCommand({
        TableName: tableName,
        Item: { ...key, ...next },
        ConditionExpression: revision === 0 ? "attribute_not_exists(pk)" : "revision = :revision",
        ExpressionAttributeValues: revision === 0 ? undefined : { ":revision": revision },
      }));
      res.json(next);
    } catch (error) {
      if (error instanceof Error && error.name === "ConditionalCheckFailedException") {
        return res.status(409).json({ message: "Notes changed in another admin session. Reload the list and try again." });
      }
      logError("Save admin notes", error);
      res.status(500).json({ message: "Could not save shared notes." });
    }
  });
}
