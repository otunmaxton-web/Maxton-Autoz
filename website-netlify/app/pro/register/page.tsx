/** /pro/register — alias to the multi-step /become-a-pro/apply form (redirect). */
import { redirect } from "next/navigation";

export default function ProRegisterAlias() {
  redirect("/become-a-pro/apply");
}
