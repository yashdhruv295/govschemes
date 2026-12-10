"use client";

import { useRouter } from "next/navigation";
import ProfileForm from "@/components/ProfileForm";
import { PageTitle } from "@/components/ui";
import { useApp } from "@/lib/app-context";
import { useLang } from "@/lib/lang-context";

export default function ProfilePage() {
  const { t } = useLang();
  const { profile, saveProfile } = useApp();
  const router = useRouter();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <PageTitle title={t("nav.profile")} sub={t("form.privacy")} />
      <ProfileForm
        initial={profile}
        onSave={async (data) => {
          await saveProfile(data);
          router.push("/dashboard");
        }}
        onCancel={() => router.back()}
      />
    </div>
  );
}
