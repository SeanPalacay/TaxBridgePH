import axios, { AxiosRequestConfig, AxiosResponse } from "axios";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error("Missing Supabase environment variables");
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

const axiosInstance = axios.create({
  baseURL: apiBaseUrl,
  headers: {
    "Content-Type": "application/json",
  },
});

// Add auth token and language interceptor
axiosInstance.interceptors.request.use(async (config) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.access_token) {
    config.headers.Authorization = `Bearer ${session.access_token}`;
  }

  // Add Accept-Language header based on user's language preference
  // Get from localStorage or cookie
  const language = typeof window !== "undefined" 
    ? localStorage.getItem("language") || "en" 
    : "en";
  config.headers["Accept-Language"] = language;

  return config;
});

export async function customInstance<T>(
  config: AxiosRequestConfig,
): Promise<T> {
  const { data } = await axiosInstance.request<T>(config);
  return data;
}


