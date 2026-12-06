import { redirect } from "next/navigation";
import { getCtx } from "@/lib/auth/context";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Kyçu" };

export default async function LoginPage() {
  if (await getCtx()) redirect("/dashboard");
  return <LoginForm />;
}
