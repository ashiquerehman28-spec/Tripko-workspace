import { PageHeader, Screen } from "@/components/screen";
import { PasswordForm } from "./password-form";

export const metadata = { title: "Change password" };

export default function AccountPage() {
  return (
    <Screen path="/account">
      {(me) => (
        <>
          <PageHeader kicker={`${me.fullName} · ${me.email}`} title="Change password" />
          <PasswordForm />
        </>
      )}
    </Screen>
  );
}
