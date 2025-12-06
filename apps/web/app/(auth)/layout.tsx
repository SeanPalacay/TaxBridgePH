import { ReactNode } from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900">
      {/* Left Panel - Branding */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 text-white">
        <div>
          <Link href="/" className="flex items-center gap-3">
            <ShieldCheck className="h-10 w-10 text-blue-400" />
            <span className="text-2xl font-bold">TaxBridge PH</span>
          </Link>
        </div>
        
        <div className="space-y-6">
          <h1 className="text-4xl font-bold leading-tight">
            BIR EIS Compliance<br />
            <span className="text-blue-400">Made Simple</span>
          </h1>
          <p className="text-lg text-slate-300 max-w-md">
            Bridge your legacy ERPs with the Bureau of Internal Revenue's Electronic 
            Invoicing System. Secure, real-time, and compliant.
          </p>
          <div className="flex gap-8 pt-4">
            <div>
              <div className="text-3xl font-bold text-blue-400">72hr</div>
              <div className="text-sm text-slate-400">Deadline Tracking</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-blue-400">RS256</div>
              <div className="text-sm text-slate-400">JWS Signing</div>
            </div>
            <div>
              <div className="text-3xl font-bold text-blue-400">10yr</div>
              <div className="text-sm text-slate-400">Data Retention</div>
            </div>
          </div>
        </div>

        <div className="text-sm text-slate-500">
          © 2025 TaxBridge PH. Compliant with RR No. 8-2022.
        </div>
      </div>

      {/* Right Panel - Auth Forms */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 bg-white">
        <div className="w-full max-w-md">
          {/* Mobile Logo */}
          <div className="lg:hidden flex items-center gap-3 mb-8 justify-center">
            <ShieldCheck className="h-8 w-8 text-blue-600" />
            <span className="text-xl font-bold text-slate-900">TaxBridge PH</span>
          </div>
          
          {children}
        </div>
      </div>
    </div>
  );
}

