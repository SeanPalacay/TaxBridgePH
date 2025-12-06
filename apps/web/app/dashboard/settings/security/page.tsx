"use client";

import * as React from "react";
import { Toaster, toast } from "sonner";
import Link from "next/link";
import {
  ArrowLeft,
  Shield,
  Smartphone,
  QrCode,
  Copy,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  Key,
  Lock,
  Eye,
  EyeOff,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export default function SecurityPage() {
  const [mfaEnabled, setMfaEnabled] = React.useState(false);
  const [showEnableDialog, setShowEnableDialog] = React.useState(false);
  const [showDisableDialog, setShowDisableDialog] = React.useState(false);
  const [verificationCode, setVerificationCode] = React.useState("");
  const [showBackupCodes, setShowBackupCodes] = React.useState(false);
  const [step, setStep] = React.useState(1);

  // Mock backup codes
  const backupCodes = [
    "ABCD-1234-EFGH",
    "IJKL-5678-MNOP",
    "QRST-9012-UVWX",
    "YZAB-3456-CDEF",
    "GHIJ-7890-KLMN",
    "OPQR-1234-STUV",
    "WXYZ-5678-ABCD",
    "EFGH-9012-IJKL",
  ];

  const handleEnableMFA = () => {
    if (verificationCode.length === 6) {
      // In production, verify with Supabase
      setMfaEnabled(true);
      setShowEnableDialog(false);
      setStep(1);
      setVerificationCode("");
      toast.success("Two-factor authentication enabled");
    }
  };

  const handleDisableMFA = () => {
    // In production, verify with Supabase
    setMfaEnabled(false);
    setShowDisableDialog(false);
    setVerificationCode("");
    toast.success("Two-factor authentication disabled");
  };

  const copyBackupCodes = () => {
    navigator.clipboard.writeText(backupCodes.join("\n"));
    toast.success("Backup codes copied to clipboard");
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <Toaster position="top-right" richColors />

      <div className="container mx-auto p-8 space-y-6 max-w-4xl">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Link href="/dashboard/settings">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Security Settings</h1>
            <p className="text-muted-foreground">
              Manage your account security and authentication
            </p>
          </div>
        </div>

        {/* MFA Status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5" />
              Two-Factor Authentication (2FA)
            </CardTitle>
            <CardDescription>
              Add an extra layer of security to your account
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between p-4 border rounded-lg">
              <div className="flex items-center gap-4">
                <div
                  className={`p-3 rounded-lg ${
                    mfaEnabled ? "bg-green-100" : "bg-slate-100"
                  }`}
                >
                  <Smartphone
                    className={`h-5 w-5 ${
                      mfaEnabled ? "text-green-600" : "text-slate-500"
                    }`}
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">Authenticator App</span>
                    <Badge
                      variant="outline"
                      className={
                        mfaEnabled
                          ? "bg-green-100 text-green-700 border-green-200"
                          : "bg-slate-100 text-slate-700 border-slate-200"
                      }
                    >
                      {mfaEnabled ? "Enabled" : "Disabled"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Use an authenticator app like Google Authenticator or Authy
                  </p>
                </div>
              </div>
              <Button
                variant={mfaEnabled ? "outline" : "default"}
                onClick={() =>
                  mfaEnabled ? setShowDisableDialog(true) : setShowEnableDialog(true)
                }
              >
                {mfaEnabled ? "Disable" : "Enable"}
              </Button>
            </div>

            {mfaEnabled && (
              <div className="mt-4">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowBackupCodes(!showBackupCodes)}
                >
                  {showBackupCodes ? (
                    <EyeOff className="h-4 w-4 mr-2" />
                  ) : (
                    <Eye className="h-4 w-4 mr-2" />
                  )}
                  {showBackupCodes ? "Hide" : "View"} Backup Codes
                </Button>

                {showBackupCodes && (
                  <div className="mt-4 p-4 bg-slate-50 rounded-lg">
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-medium text-sm">Backup Codes</span>
                      <Button variant="ghost" size="sm" onClick={copyBackupCodes}>
                        <Copy className="h-4 w-4 mr-1" />
                        Copy All
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2 font-mono text-sm">
                      {backupCodes.map((code, i) => (
                        <div
                          key={i}
                          className="p-2 bg-white rounded border text-center"
                        >
                          {code}
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-3">
                      Store these codes safely. Each code can only be used once.
                    </p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Password */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5" />
              Password
            </CardTitle>
            <CardDescription>Change your account password</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline">Change Password</Button>
            <p className="text-xs text-muted-foreground mt-2">
              You will be signed out and redirected to reset your password via email.
            </p>
          </CardContent>
        </Card>

        {/* Active Sessions */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Key className="h-5 w-5" />
              Active Sessions
            </CardTitle>
            <CardDescription>
              Manage devices that are signed in to your account
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                <div className="flex items-center gap-3">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                  <div>
                    <div className="font-medium text-sm">Current Session</div>
                    <div className="text-xs text-muted-foreground">
                      Windows • Chrome • Manila, Philippines
                    </div>
                  </div>
                </div>
                <Badge variant="outline" className="bg-green-100 text-green-700">
                  Active Now
                </Badge>
              </div>
            </div>
            <Button variant="outline" size="sm" className="mt-4">
              Sign Out All Other Sessions
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Enable MFA Dialog */}
      <Dialog open={showEnableDialog} onOpenChange={setShowEnableDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Enable Two-Factor Authentication</DialogTitle>
            <DialogDescription>
              {step === 1
                ? "Scan the QR code with your authenticator app"
                : "Enter the verification code from your app"}
            </DialogDescription>
          </DialogHeader>

          {step === 1 ? (
            <div className="py-4">
              <div className="flex justify-center mb-4">
                <div className="p-4 bg-white border rounded-lg">
                  <QrCode className="h-32 w-32 text-slate-800" />
                </div>
              </div>
              <p className="text-center text-sm text-muted-foreground">
                Can't scan? Enter this code manually:
              </p>
              <div className="mt-2 p-2 bg-slate-100 rounded text-center font-mono text-sm">
                ABCD EFGH IJKL MNOP
              </div>
            </div>
          ) : (
            <div className="py-4 space-y-4">
              <div className="space-y-2">
                <Label>Verification Code</Label>
                <Input
                  value={verificationCode}
                  onChange={(e) =>
                    setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  className="text-center text-2xl tracking-widest"
                  maxLength={6}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            {step === 1 ? (
              <Button onClick={() => setStep(2)}>Continue</Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setStep(1)}>
                  Back
                </Button>
                <Button
                  onClick={handleEnableMFA}
                  disabled={verificationCode.length !== 6}
                >
                  Verify & Enable
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Disable MFA Dialog */}
      <Dialog open={showDisableDialog} onOpenChange={setShowDisableDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Disable Two-Factor Authentication</DialogTitle>
            <DialogDescription>
              Enter your verification code to confirm disabling 2FA
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg mb-4">
              <div className="flex gap-3">
                <AlertTriangle className="h-5 w-5 text-amber-600" />
                <p className="text-sm text-amber-800">
                  Disabling 2FA will make your account less secure. Only proceed if
                  necessary.
                </p>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Verification Code</Label>
              <Input
                value={verificationCode}
                onChange={(e) =>
                  setVerificationCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="000000"
                className="text-center text-2xl tracking-widest"
                maxLength={6}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDisableDialog(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDisableMFA}
              disabled={verificationCode.length !== 6}
            >
              Disable 2FA
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

