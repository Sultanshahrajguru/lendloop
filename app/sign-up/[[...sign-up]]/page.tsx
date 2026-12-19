import { SignUp } from "@clerk/nextjs";
import { SetupNotice } from "@/components/providers";
import { isConfigured } from "@/lib/config";

export default function SignUpPage() {
  if (!isConfigured) return <SetupNotice />;
  return (
    <div className="centred">
      <SignUp />
    </div>
  );
}
