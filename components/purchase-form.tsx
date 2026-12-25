"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { showMoment } from "@/components/moments";
import { Button } from "@/components/ui/button";
import { addPurchase } from "@/app/g/[slug]/actions";
import { purchaseOptions } from "@/lib/purchase-categories";
import { centsToEuroInput, parseEuroToCents } from "@/lib/format";
import { formatEuro } from "@/lib/utils";

interface Props {
  slug: string;
  products: { id: string; name: string }[];
  currency: string;
}

export function PurchaseForm({ slug, products, currency }: Props) {
  const [pending, startTransition] = useTransition();
  const options = purchaseOptions(products.map((p) => p.name));
  const [productName, setProductName] = useState(
    options.own[0] ?? options.suggestions[0] ?? "",
  );
  const [customProduct, setCustomProduct] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalProduct = customProduct.trim() || productName.trim();
    if (!finalProduct) return toast.error("Produkt fehlt");
    // Streng lesen: „1.234“ oder „12abc“ dürfen nicht still zu einem anderen Betrag werden.
    const cents = parseEuroToCents(amount);
    if (cents === null || cents <= 0) return toast.error("Bitte einen Betrag wie 12,99 eingeben.");
    if (cents > 50_000) return toast.error("Ein Einkauf darf höchstens 500 € betragen.");

    const fd = new FormData();
    fd.set("slug", slug);
    fd.set("productName", finalProduct);
    fd.set("amountEuro", centsToEuroInput(cents).replace(",", "."));
    if (note.trim()) fd.set("note", note.trim());

    startTransition(async () => {
      try {
        const res = await addPurchase(fd);
        if (!res.ok) {
          toast.error(res.message);
          return;
        }
        showMoment("purchase", {
          sub: `${finalProduct} für ${formatEuro(cents, currency)}. Danke fürs Besorgen!`,
        });
        setCustomProduct("");
        setAmount("");
        setNote("");
      } catch {
        toast.error("Das hat nicht geklappt. Bitte versuch es noch einmal.");
      }
    });
  };

  return (
    <form
      onSubmit={submit}
      className="grid gap-2 bg-papier rounded-3xl p-4 shadow-warm"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <select
          value={productName}
          onChange={(e) => setProductName(e.target.value)}
          disabled={customProduct.length > 0}
          aria-label="Was wurde eingekauft?"
          className="w-full min-w-0 rounded-xl bg-crema shadow-[inset_0_1px_2px_rgba(91,58,30,0.18),inset_0_0_0_1px_rgba(166,124,82,0.22)] px-3 py-2 text-sm disabled:opacity-50"
        >
          {options.own.length > 0 && (
            <optgroup label="Eure Einkäufe">
              {options.own.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
          {options.suggestions.length > 0 && (
            <optgroup label={options.own.length > 0 ? "Weitere Vorschläge" : "Vorschläge"}>
              {options.suggestions.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <input
          type="text"
          value={customProduct}
          onChange={(e) => setCustomProduct(e.target.value)}
          placeholder="oder etwas anderes, z. B. Kekse"
          aria-label="Anderer Einkauf"
          maxLength={60}
          className="w-full min-w-0 rounded-xl bg-crema shadow-[inset_0_1px_2px_rgba(91,58,30,0.18),inset_0_0_0_1px_rgba(166,124,82,0.22)] px-3 py-2 text-sm"
        />
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-[1fr_2fr] gap-2">
        <input
          type="text"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="12,99"
          aria-label="Betrag in Euro"
          className="col-span-1 w-full min-w-0 rounded-xl bg-crema shadow-[inset_0_1px_2px_rgba(91,58,30,0.18),inset_0_0_0_1px_rgba(166,124,82,0.22)] px-3 py-2 text-sm"
        />
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Notiz (optional)"
          aria-label="Notiz"
          maxLength={200}
          className="col-span-2 sm:col-span-1 w-full min-w-0 rounded-xl bg-crema shadow-[inset_0_1px_2px_rgba(91,58,30,0.18),inset_0_0_0_1px_rgba(166,124,82,0.22)] px-3 py-2 text-sm"
        />
      </div>
      <Button type="submit" size="sm" loading={pending} className="w-full">
        {pending ? "Wird eingetragen" : "Eintragen"}
      </Button>
    </form>
  );
}
