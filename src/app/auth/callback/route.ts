import { NextResponse } from "next/server";
import { getCanonicalSiteUrl, safeInternalAdminPath } from "@/lib/site-url";
import { hasSupabasePublicEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { provisionAdminProfileForUser } from "@/lib/repositories/adminRepository";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const siteUrl = getCanonicalSiteUrl(requestUrl.origin);
  const next = safeInternalAdminPath(requestUrl.searchParams.get("next"));

  if (!hasSupabasePublicEnv()) {
    return NextResponse.redirect(new URL("/admin/login?error=oauth_unavailable", siteUrl));
  }

  if (!code) {
    return NextResponse.redirect(new URL("/admin/login?error=oauth_unavailable", siteUrl));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(new URL("/admin/login?error=oauth_unavailable", siteUrl));
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?error=unauthorized", siteUrl));
  }

  const { status } = await provisionAdminProfileForUser(user);

  if (status === "unauthorized_email") {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?error=unauthorized_email", siteUrl));
  }

  if (status === "profile_inactive") {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?error=profile_inactive", siteUrl));
  }

  if (status === "profile_conflict") {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?error=profile_conflict", siteUrl));
  }

  if (status === "provisioning_failed") {
    await supabase.auth.signOut();
    return NextResponse.redirect(new URL("/admin/login?error=provisioning_failed", siteUrl));
  }

  return NextResponse.redirect(new URL(next, siteUrl));
}
