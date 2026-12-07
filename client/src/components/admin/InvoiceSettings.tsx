import { parseInvoicePaymentDetails } from "./payment-invoice";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DEFAULT_DISPATCH_BUFFER_DAYS, invoiceTermsSchema } from "@shared/invoice-terms";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const path = "/api/admin/invoice-terms";

function InvoiceTermsForm() {
  const queryClient = useQueryClient();
  const settings = useQuery({
    queryKey: [path],
    queryFn: async () => invoiceTermsSchema.parse(await (await apiRequest("GET", path)).json()),
  });
  const [draft, setDraft] = useState<string>();
  const [dispatchDraft, setDispatchDraft] = useState<string>();
  const [paymentDraft, setPaymentDraft] = useState<string>();
  const [accountNameDraft, setAccountNameDraft] = useState<string>();
  const paymentDetails = paymentDraft ?? settings.data?.paymentDetails ?? "";
  const accountName = accountNameDraft ?? settings.data?.accountName ??
    parseInvoicePaymentDetails(paymentDetails).bankDetails.get("Acct Name") ?? "";
  const days = draft ?? settings.data?.days.toString() ?? "";
  const dispatchDays = dispatchDraft ?? String(settings.data?.dispatchBufferDays ?? DEFAULT_DISPATCH_BUFFER_DAYS);
  const save = useMutation({
    mutationFn: async () => {
      const terms = invoiceTermsSchema.parse({
        days: Number(days),
        dispatchBufferDays: dispatchDraft === undefined ? undefined : Number(dispatchDraft),
        paymentDetails: paymentDraft,
        accountName: accountNameDraft,
      });
      const saved = invoiceTermsSchema.parse(await (await apiRequest("PUT", path, terms)).json());
      if (terms.accountName !== undefined && saved.accountName !== terms.accountName) {
        throw new Error("The server did not save the account name. Restart the local server and try again.");
      }
      if (terms.dispatchBufferDays !== undefined && saved.dispatchBufferDays !== terms.dispatchBufferDays) {
        throw new Error("The server did not save the dispatch buffer.");
      }
      return saved;
    },
    onSuccess: (terms) => {
      queryClient.setQueryData([path], terms);
      setDraft(undefined);
      setDispatchDraft(undefined);
      setPaymentDraft(undefined);
      setAccountNameDraft(undefined);
    },
  });

  if (settings.isPending) return <p>Loading invoice settings…</p>;
  if (settings.isError) return <p role="alert">Could not load invoice settings.</p>;

  return (
    <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <label className="block space-y-1">
        <span>Days after sending</span>
        <Input type="number" min={0} max={365} step={1} required value={days} disabled={save.isPending}
          onChange={(event) => { setDraft(event.target.value); save.reset(); }} />
      </label>
      <label className="block space-y-1">
        <span>Extra business days for dispatch</span>
        <Input type="number" min={0} max={365} step={1} required value={dispatchDays} disabled={save.isPending}
          aria-describedby="dispatch-buffer-description"
          onChange={(event) => { setDispatchDraft(event.target.value); save.reset(); }} />
        <p id="dispatch-buffer-description" className="text-sm text-muted-foreground">
          Added to the total making time when estimating dispatch on a new invoice.
        </p>
      </label>
      <label className="block space-y-1">
        <span>Payment details</span>
        <Textarea rows={4} maxLength={1000} value={paymentDetails} disabled={save.isPending}
          placeholder={"BSB: \nAcct number: "}
          onChange={(event) => { setPaymentDraft(event.target.value); save.reset(); }} />
      </label>
      <label className="block space-y-1">
        <span>Acct Name</span>
        <Input value={accountName} maxLength={200} disabled={save.isPending}
          onChange={(event) => { setAccountNameDraft(event.target.value); save.reset(); }} />
      </label>
      <Button type="submit" disabled={save.isPending}>Save invoice settings</Button>
      {save.isSuccess && <p role="status">Invoice settings saved.</p>}
      {save.isError && <p role="alert">{save.error.message}</p>}
    </form>
  );
}

export function InvoiceSettings() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="rounded-xl text-muted-foreground">Invoice settings</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-sm overflow-y-auto rounded-2xl">
        <DialogHeader>
          <DialogTitle>Invoice settings</DialogTitle>
          <DialogDescription>Set the payment terms and instructions added to new invoices.</DialogDescription>
        </DialogHeader>
        <InvoiceTermsForm />
      </DialogContent>
    </Dialog>
  );
}
