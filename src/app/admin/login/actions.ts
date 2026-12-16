"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCanonicalSiteUrl } from "@/lib/site-url";
import { hasSupabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export async function signInWithGoogle() {
  if (!hasSupabasePublicEnv()) {
    redirect("/admin/login?error=oauth_unavailable");
  }

  const headerStore = await headers();
  const origin = getCanonicalSiteUrl(headerStore.get("origin"));
  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback`,
    },
  });

  if (error || !data.url) {
    redirect("/admin/login?error=oauth_unavailable");
  }

  redirect(data.url);
}
