import { test, expect } from "@playwright/test";

/**
 * E2E Tests for Authentication Flow
 * Tests login, register, and protected routes
 */

test.describe("Authentication", () => {
  test.beforeEach(async ({ page }) => {
    // Clear cookies before each test
    await page.context().clearCookies();
  });

  test("should display login page", async ({ page }) => {
    await page.goto("/login");
    
    await expect(page.getByRole("heading", { name: /welcome back/i })).toBeVisible();
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByLabel(/password/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  });

  test("should show validation errors for empty form", async ({ page }) => {
    await page.goto("/login");
    
    // Click sign in without filling form
    await page.getByRole("button", { name: /sign in/i }).click();
    
    // Should show validation errors
    await expect(page.getByText(/valid email/i)).toBeVisible();
  });

  test("should show error for invalid credentials", async ({ page }) => {
    await page.goto("/login");
    
    await page.getByLabel(/email/i).fill("invalid@test.com");
    await page.getByLabel(/password/i).fill("wrongpassword");
    await page.getByRole("button", { name: /sign in/i }).click();
    
    // Should show error message
    await expect(page.getByText(/invalid email or password/i)).toBeVisible({ timeout: 10000 });
  });

  test("should navigate to register page", async ({ page }) => {
    await page.goto("/login");
    
    await page.getByRole("link", { name: /create an account/i }).click();
    
    await expect(page).toHaveURL("/register");
    await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible();
  });

  test("should redirect to login for protected routes", async ({ page }) => {
    await page.goto("/dashboard");
    
    // Should redirect to login
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("Registration", () => {
  test("should display registration form", async ({ page }) => {
    await page.goto("/register");
    
    await expect(page.getByRole("heading", { name: /create your account/i })).toBeVisible();
    await expect(page.getByLabel(/organization name/i)).toBeVisible();
    await expect(page.getByLabel(/tax identification/i)).toBeVisible();
  });

  test("should validate TIN format", async ({ page }) => {
    await page.goto("/register");
    
    await page.getByLabel(/organization name/i).fill("Test Company");
    await page.getByLabel(/tax identification/i).fill("invalid-tin");
    await page.getByRole("button", { name: /continue/i }).click();
    
    // Should show TIN format error
    await expect(page.getByText(/tin must be in format/i)).toBeVisible();
  });

  test("should proceed to step 2 with valid step 1", async ({ page }) => {
    await page.goto("/register");
    
    await page.getByLabel(/organization name/i).fill("Test Company Inc.");
    await page.getByLabel(/tax identification/i).fill("123-456-789-00000");
    await page.getByRole("button", { name: /continue/i }).click();
    
    // Should show step 2 fields
    await expect(page.getByLabel(/your full name/i)).toBeVisible();
    await expect(page.getByLabel(/email address/i)).toBeVisible();
  });

  test("should validate password requirements", async ({ page }) => {
    await page.goto("/register");
    
    // Fill step 1
    await page.getByLabel(/organization name/i).fill("Test Company Inc.");
    await page.getByLabel(/tax identification/i).fill("123-456-789-00000");
    await page.getByRole("button", { name: /continue/i }).click();
    
    // Fill step 2 with weak password
    await page.getByLabel(/your full name/i).fill("Test User");
    await page.getByLabel(/email address/i).fill("test@example.com");
    await page.getByLabel("Password").fill("weak");
    await page.getByLabel("Confirm Password").fill("weak");
    await page.getByRole("button", { name: /create account/i }).click();
    
    // Should show password requirements error
    await expect(page.getByText(/at least 8 characters/i)).toBeVisible();
  });
});

test.describe("Dashboard Access", () => {
  // These tests would require a mock auth state
  // In a real setup, you'd use fixtures to pre-authenticate
  
  test.skip("should display dashboard for authenticated user", async ({ page }) => {
    // Mock authentication would go here
    await page.goto("/dashboard");
    
    await expect(page.getByRole("heading", { name: /dashboard/i })).toBeVisible();
    await expect(page.getByText(/compliance overview/i)).toBeVisible();
  });
});

