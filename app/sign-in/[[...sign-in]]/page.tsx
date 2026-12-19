import { SignIn } from "@clerk/nextjs";
import { SetupNotice } from "@/components/providers";
import { isConfigured } from "@/lib/config";

export default function SignInPage() {
  if (!isConfigured) return <SetupNotice />;
  return (
    <div className="centred">
      <SignIn />
    </div>
  );
}
