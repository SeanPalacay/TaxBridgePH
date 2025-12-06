"use client";

import * as React from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { usePostSigningKeys } from "@/api/generated/signing-keys/signing-keys";
import type { PostSigningKeys201 } from "@/api/generated/taxBridgePHAPI.schemas";
import { useQueryClient } from "@tanstack/react-query";

interface KeyUploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function KeyUploadDialog({ open, onOpenChange }: KeyUploadDialogProps) {
  const [file, setFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [validationResult, setValidationResult] = React.useState<any>(null);
  const [error, setError] = React.useState<string | null>(null);
  const uploadMutation = usePostSigningKeys();
  const queryClient = useQueryClient();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile && selectedFile.name.endsWith(".pem")) {
      setFile(selectedFile);
      setError(null);
      setValidationResult(null);
    } else {
      setError("Please select a .pem file");
    }
  };

  const handleUpload = async () => {
    if (!file) {
      setError("Please select a file");
      return;
    }

    setUploading(true);
    setError(null);

    try {
      // Get Supabase client
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

      if (!supabaseUrl || !supabaseAnonKey) {
        throw new Error("Supabase configuration missing");
      }

      const supabase = createClient(supabaseUrl, supabaseAnonKey);

      // Get current session
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error("Not authenticated");
      }

      // Upload to Supabase Storage
      const fileExt = file.name.split(".").pop();
      const fileName = `signing-keys/${session.user.id}/${Date.now()}.${fileExt}`;
      const filePath = fileName;

      const { data: uploadData, error: uploadError } = await supabase.storage
        .from("signing-keys")
        .upload(filePath, file, {
          contentType: "application/x-pem-file",
          upsert: false,
        });

      if (uploadError) {
        throw new Error(`Upload failed: ${uploadError.message}`);
      }

      // Get signed URL
      const { data: signedUrlData, error: signedUrlError } = await supabase.storage
        .from("signing-keys")
        .createSignedUrl(filePath, 3600); // 1 hour expiry

      if (signedUrlError || !signedUrlData) {
        throw new Error("Failed to create signed URL");
      }

      // Call API to validate and store
      const result = await uploadMutation.mutateAsync({
        data: {
          storageUrl: signedUrlData.signedUrl,
        },
      }) as PostSigningKeys201;

      if (result.success && result.result.isValid) {
        setValidationResult(result.result);
        // Invalidate keys query to refresh the list
        queryClient.invalidateQueries({ queryKey: ["/signing-keys"] });
        // Close dialog after a short delay
        setTimeout(() => {
          onOpenChange(false);
          setFile(null);
          setValidationResult(null);
        }, 2000);
      } else {
        setError(result.result.errors?.join(", ") || "Validation failed");
        setValidationResult(result.result);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Upload Signing Key</DialogTitle>
          <DialogDescription>
            Upload a PEM-formatted private key. The key will be validated before storage.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">Select PEM file</label>
            <input
              type="file"
              accept=".pem"
              onChange={handleFileChange}
              className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          {validationResult && (
            <div className="p-4 bg-gray-50 rounded-md">
              <h4 className="font-medium mb-2">Validation Result</h4>
              <div className="space-y-1 text-sm">
                <div>
                  <span className="font-medium">Key ID:</span> {validationResult.kid}
                </div>
                <div>
                  <span className="font-medium">Fingerprint:</span> {validationResult.fingerprint}
                </div>
                <div>
                  <span className="font-medium">Status:</span>{" "}
                  <span className={validationResult.isValid ? "text-green-600" : "text-red-600"}>
                    {validationResult.isValid ? "Valid" : "Invalid"}
                  </span>
                </div>
                {validationResult.errors && validationResult.errors.length > 0 && (
                  <div className="mt-2">
                    <span className="font-medium text-red-600">Errors:</span>
                    <ul className="list-disc list-inside text-red-600">
                      {validationResult.errors.map((err: string, i: number) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-800">
              {error}
            </div>
          )}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button onClick={handleUpload} disabled={!file || uploading}>
            {uploading ? "Uploading..." : "Upload & Validate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

