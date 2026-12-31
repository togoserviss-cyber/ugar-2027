import HostPanel from "@/components/HostPanel";
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <HostPanel code={(await params).code} />;
}
