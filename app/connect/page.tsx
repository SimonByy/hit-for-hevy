import { Suspense } from "react";
import { APP_NAME } from "@/lib/config";
import { ConnectAction } from "@/components/screens/ConnectAction";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { LargeTitlePage } from "@/components/ui/LargeTitlePage";
import { Row } from "@/components/ui/Row";

const SIGN_IN_ERRORS: Record<string, string> = {
  denied: "You didn't allow access. Nothing was connected.",
  state: "The sign-in link expired. Try again.",
  exchange: "Hevy didn't accept the sign-in. Try again.",
  server: "Something went wrong on our side. Try again.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function ConnectPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <LargeTitlePage title="Sign in with Hevy">
      <p className="pb-6 text-[17px] leading-[22px] text-secondary">
        Your {APP_NAME} account is your Hevy account, so there&apos;s nothing new to remember. {APP_NAME} reads your
        workouts and writes targets into your own routine notes only when you tap Add to Hevy.
      </p>

      <Suspense fallback={null}>
        <SignInError searchParams={searchParams} />
      </Suspense>

      <InsetGroup header="What we access">
        <Row label="Workouts and exercise history" value="Read" />
        <Row label="Routines and folders" value="Read, edit notes only" />
        <Row label="Exercises" value="Read" />
      </InsetGroup>

      <InsetGroup
        header="What we store"
        footer="Disconnect in Settings to delete all your data. You can also remove access in Hevy under Settings, Apps and AI plugins."
      >
        <Row label="Your Hevy connection, encrypted" />
        <Row label="Your settings, plan and goals" />
        <Row label="Sets, weights and reps of your workouts" />
        <Row label="A backup of notes we change, for Undo" />
        <Row label="Your phone's push address, if you want reminders" />
      </InsetGroup>

      <p className="pt-2 text-center text-[13px] leading-[18px] text-secondary">
        Not made by or affiliated with Hevy.
      </p>

      <ConnectAction />
    </LargeTitlePage>
  );
}

async function SignInError({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const key = typeof params.error === "string" ? params.error : undefined;
  const message = key !== undefined && Object.hasOwn(SIGN_IN_ERRORS, key) ? SIGN_IN_ERRORS[key] : undefined;
  if (message === undefined) {
    return null;
  }
  return (
    <InsetGroup>
      <Row label={message} />
    </InsetGroup>
  );
}
