"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, AlertCircle, Mail, Lock, Building2, User, CheckCircle } from "lucide-react";

// TIN format: 000-000-000-00000 (15 chars with dashes)
const tinRegex = /^\d{3}-\d{3}-\d{3}-\d{5}$/;

const registerSchema = z.object({
  // Organization details (TENANT-01)
  organizationName: z.string().min(2, "Organization name is required"),
  tin: z.string().regex(tinRegex, "TIN must be in format 000-000-000-00000"),
  // User details
  fullName: z.string().min(2, "Full name is required"),
  email: z.string().email("Please enter a valid email address"),
  password: z.string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords do not match",
  path: ["confirmPassword"],
});

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);

  const form = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      organizationName: "",
      tin: "",
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(data: RegisterFormData) {
    setIsLoading(true);
    setError(null);

    try {
      const supabase = createClient();

      // 1. Create user account
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: data.email,
        password: data.password,
        options: {
          data: {
            full_name: data.fullName,
            organization_name: data.organizationName,
            tin: data.tin,
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (authError) {
        // Provide more specific error messages
        if (authError.message.includes("already registered") || authError.message.includes("already exists")) {
          setError("An account with this email already exists. Please sign in instead.");
        } else if (authError.message.includes("email rate limit")) {
          setError("Too many registration attempts. Please wait a few minutes and try again.");
        } else if (authError.message.includes("password")) {
          setError("Password does not meet requirements. Please check and try again.");
        } else if (authError.message.includes("email")) {
          setError("Invalid email address. Please check and try again.");
        } else {
          // Show the actual error message from Supabase
          setError(authError.message || "Registration failed. Please try again.");
        }
        console.error("Registration error:", authError);
        return;
      }

      if (authData.user) {
        setSuccess(true);
        // Note: If email confirmation is enabled in Supabase, the user will need to verify their email
        // before they can sign in. The success message already explains this.
      } else {
        // This shouldn't happen, but handle it gracefully
        setError("Registration initiated but user data not returned. Please check your email for verification.");
      }
    } catch (error: any) {
      console.error("Registration exception:", error);
      setError(error?.message || "An unexpected error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  // Success state
  if (success) {
    return (
      <Card className="border-0 shadow-none">
        <CardHeader className="space-y-1 px-0 text-center">
          <div className="mx-auto mb-4 h-16 w-16 rounded-full bg-green-100 flex items-center justify-center">
            <CheckCircle className="h-8 w-8 text-green-600" />
          </div>
          <CardTitle className="text-2xl font-bold">Check your email</CardTitle>
          <CardDescription className="text-base">
            We've sent a verification link to your email address.
            Please click the link to verify your account.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0 space-y-4">
          <div className="bg-slate-50 rounded-lg p-4 text-sm text-slate-600">
            <p className="font-medium mb-2">What happens next?</p>
            <ol className="list-decimal list-inside space-y-1">
              <li>Click the verification link in your email</li>
              <li>Complete your organization setup</li>
              <li>Upload your BIR-registered RSA key</li>
              <li>Start transmitting invoices</li>
            </ol>
          </div>
          <Link href="/login">
            <Button variant="outline" className="w-full">
              Return to sign in
            </Button>
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-0 shadow-none">
      <CardHeader className="space-y-1 px-0">
        <CardTitle className="text-2xl font-bold">Create your account</CardTitle>
        <CardDescription>
          {step === 1
            ? "Enter your organization details to get started"
            : "Create your admin account"}
        </CardDescription>
        {/* Step indicator */}
        <div className="flex gap-2 pt-2">
          <div className={`h-1 flex-1 rounded-full ${step >= 1 ? "bg-blue-600" : "bg-slate-200"}`} />
          <div className={`h-1 flex-1 rounded-full ${step >= 2 ? "bg-blue-600" : "bg-slate-200"}`} />
        </div>
      </CardHeader>

      <CardContent className="px-0">
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {step === 1 && (
            <>
              {/* Organization Name */}
              <div className="space-y-2">
                <Label htmlFor="organizationName">Organization Name</Label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="organizationName"
                    placeholder="Acme Corporation Inc."
                    className="pl-10"
                    disabled={isLoading}
                    {...form.register("organizationName")}
                  />
                </div>
                {form.formState.errors.organizationName && (
                  <p className="text-sm text-destructive">
                    {form.formState.errors.organizationName.message}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Use your BIR-registered business name
                </p>
              </div>

              {/* TIN */}
              <div className="space-y-2">
                <Label htmlFor="tin">Tax Identification Number (TIN)</Label>
                <Input
                  id="tin"
                  placeholder="000-000-000-00000"
                  disabled={isLoading}
                  {...form.register("tin")}
                />
                {form.formState.errors.tin && (
                  <p className="text-sm text-destructive">
                    {form.formState.errors.tin.message}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Your 12-digit BIR Tax Identification Number
                </p>
              </div>

              <Button
                type="button"
                className="w-full"
                onClick={async () => {
                  const isValid = await form.trigger(["organizationName", "tin"]);
                  if (isValid) setStep(2);
                }}
              >
                Continue
              </Button>
            </>
          )}

          {step === 2 && (
            <>
              {/* Full Name */}
              <div className="space-y-2">
                <Label htmlFor="fullName">Your Full Name</Label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="fullName"
                    placeholder="Juan Dela Cruz"
                    className="pl-10"
                    disabled={isLoading}
                    {...form.register("fullName")}
                  />
                </div>
                {form.formState.errors.fullName && (
                  <p className="text-sm text-destructive">
                    {form.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              {/* Email */}
              <div className="space-y-2">
                <Label htmlFor="email">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    placeholder="you@company.com"
                    className="pl-10"
                    disabled={isLoading}
                    {...form.register("email")}
                  />
                </div>
                {form.formState.errors.email && (
                  <p className="text-sm text-destructive">
                    {form.formState.errors.email.message}
                  </p>
                )}
              </div>

              {/* Password */}
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    placeholder="Create a strong password"
                    className="pl-10"
                    disabled={isLoading}
                    {...form.register("password")}
                  />
                </div>
                {form.formState.errors.password && (
                  <p className="text-sm text-destructive">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              {/* Confirm Password */}
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="confirmPassword"
                    type="password"
                    placeholder="Confirm your password"
                    className="pl-10"
                    disabled={isLoading}
                    {...form.register("confirmPassword")}
                  />
                </div>
                {form.formState.errors.confirmPassword && (
                  <p className="text-sm text-destructive">
                    {form.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(1)}
                  disabled={isLoading}
                >
                  Back
                </Button>
                <Button type="submit" className="flex-1" disabled={isLoading}>
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating account...
                    </>
                  ) : (
                    "Create account"
                  )}
                </Button>
              </div>
            </>
          )}
        </form>
      </CardContent>

      <CardFooter className="flex flex-col gap-4 px-0 pt-4">
        <p className="text-sm text-center text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="text-blue-600 hover:underline font-medium">
            Sign in
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}

