"use client";

import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { saveProfile } from "./actions";

interface Props {
  slug: string;
  initialName: string;
  initialEmail: string;
  initialPaypal: string;
}

export function ProfileForm({
  slug,
  initialName,
  initialEmail,
  initialPaypal,
}: Props) {
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [paypal, setPaypal] = useState(initialPaypal);
  const [pending, startTransition] = useTransition();
  const [justSaved, setJustSaved] = useState(false);

  const dirty =
    name !== initialName ||
    email !== initialEmail ||
    paypal !== initialPaypal;

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!dirty || pending) return;

    startTransition(async () => {
      try {
        const res = await saveProfile(slug, {
          name: name.trim(),
          email: email.trim(),
          paypalHandle: paypal.trim(),
        });
        if (!res.ok) {
          toast.error(res.message);
          return;
        }
        toast.success("Gespeichert");
        setJustSaved(true);
        setTimeout(() => setJustSaved(false), 2000);
      } catch {
        toast.error("Das hat nicht geklappt. Bitte versuch es noch einmal.");
      }
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-5 bg-papier rounded-2xl p-6  shadow-warm-sm"
    >
      <Field label="Name">
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          maxLength={50}
          className="w-full rounded-xl bg-crema shadow-[inset_0_1px_2px_rgba(91,58,30,0.18),inset_0_0_0_1px_rgba(166,124,82,0.22)] px-4 py-3 focus:outline-none focus:border-nuss focus:ring-2 focus:ring-nuss/25 transition-colors"
        />
      </Field>

      <Field
        label={
          <>
            E-Mail{" "}
            <span className="text-roest font-normal">(optional)</span>
          </>
        }
      >
        <input
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          maxLength={200}
          placeholder="du@beispiel.de"
          className="w-full rounded-xl bg-crema shadow-[inset_0_1px_2px_rgba(91,58,30,0.18),inset_0_0_0_1px_rgba(166,124,82,0.22)] px-4 py-3 focus:outline-none focus:border-nuss focus:ring-2 focus:ring-nuss/25 transition-colors"
        />
        <p className="mt-1.5 text-xs text-roest">
          Mit E-Mail kommst du auch auf einem neuen Gerät wieder in deine Kasse: Wir schicken dir dann
          einen Code. Sonst nutzen wir die Adresse nicht.
        </p>
      </Field>

      <Field label="PayPal.Me-Name">
        <input
          name="paypalHandle"
          value={paypal}
          onChange={(e) => setPaypal(e.target.value)}
          maxLength={120}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="deinname"
          className="w-full rounded-xl bg-crema shadow-[inset_0_1px_2px_rgba(91,58,30,0.18),inset_0_0_0_1px_rgba(166,124,82,0.22)] px-4 py-3 focus:outline-none focus:border-nuss focus:ring-2 focus:ring-nuss/25 transition-colors"
        />
        <p className="mt-1.5 text-xs text-roest">
          Der Teil nach paypal.me/, oder füg einfach den ganzen Link ein. Damit
          können dir andere direkt den richtigen Betrag überweisen.
        </p>
      </Field>

      <Button
        type="submit"
        size="lg"
        loading={pending}
        disabled={!dirty && !justSaved}
        className="w-full"
      >
        {justSaved ? (
          <>
            <Check className="w-5 h-5" strokeWidth={3} />
            Gespeichert
          </>
        ) : pending ? (
          "Speichert…"
        ) : dirty ? (
          "Speichern"
        ) : (
          "Keine Änderungen"
        )}
      </Button>
    </form>
  );
}

function Field({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-sm font-medium text-espresso mb-1">
        {label}
      </label>
      {children}
    </div>
  );
}
