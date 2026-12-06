import { redirect } from "next/navigation";
import { getCtx } from "@/lib/auth/context";
import { RegisterForm } from "./RegisterForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Krijo llogari" };

export default async function RegisterPage() {
  if (await getCtx()) redirect("/dashboard");
  return <RegisterForm />;
}
