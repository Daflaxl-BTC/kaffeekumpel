import { LoginClient } from "./login-client";

export const metadata = {
  title: "Zu meiner Kasse",
  description:
    "Scanne den QR-Code deiner Kasse oder gib den 6-stelligen Code ein.",
};

export default function LoginPage() {
  return (
    <main className="min-h-screen px-6 py-12 max-w-md mx-auto">
      <a
        href="/"
        className="kk-link inline-flex min-h-[44px] items-center text-[0.9375rem]"
      >
        Zur Startseite
      </a>
      <h1 className="font-display text-3xl font-semibold leading-tight text-espresso mb-2">
        Schon eine Kasse?
      </h1>
      <p className="text-roest mb-8">
        Scan den QR-Code an der Kaffeemaschine oder tipp den 6-stelligen Code
        ein, den dir jemand aus der Kasse geschickt hat.
      </p>

      <LoginClient />
    </main>
  );
}
