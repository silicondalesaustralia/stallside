import { redirect } from "next/navigation";

/** Connectors UI removed — Social integrations will ship via a new partner setup. */
export default function ConnectorsPage() {
  redirect("/dashboard/social");
}
