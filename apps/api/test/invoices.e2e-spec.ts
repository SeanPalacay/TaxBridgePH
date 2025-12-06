import { Test, TestingModule } from "@nestjs/testing";
import { INestApplication } from "@nestjs/common";
import * as request from "supertest";
import { AppModule } from "../src/app.module";

/**
 * E2E Tests for Invoices API
 * Tests the full request/response cycle for invoice operations
 */
describe("InvoicesController (e2e)", () => {
  let app: INestApplication;
  let authToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    // Mock authentication - in real tests, use test JWT
    authToken = "Bearer test-jwt-token";
  });

  afterAll(async () => {
    await app.close();
  });

  describe("GET /invoices/kpis", () => {
    it("should return compliance KPIs", async () => {
      const response = await request(app.getHttpServer())
        .get("/invoices/kpis")
        .set("Authorization", authToken)
        .expect(200);

      expect(response.body).toHaveProperty("pendingTransmission");
      expect(response.body).toHaveProperty("approachingDeadline");
      expect(response.body).toHaveProperty("overdue");
      expect(response.body).toHaveProperty("rejected");
      expect(typeof response.body.pendingTransmission).toBe("number");
    });

    it("should return 401 without auth token", async () => {
      await request(app.getHttpServer())
        .get("/invoices/kpis")
        .expect(401);
    });
  });

  describe("GET /invoices", () => {
    it("should return paginated invoices", async () => {
      const response = await request(app.getHttpServer())
        .get("/invoices")
        .set("Authorization", authToken)
        .query({ page: 1, limit: 10 })
        .expect(200);

      expect(response.body).toHaveProperty("data");
      expect(response.body).toHaveProperty("total");
      expect(response.body).toHaveProperty("page");
      expect(response.body).toHaveProperty("limit");
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it("should filter by status", async () => {
      const response = await request(app.getHttpServer())
        .get("/invoices")
        .set("Authorization", authToken)
        .query({ status: ["SIGNED", "QUEUED"] })
        .expect(200);

      expect(response.body).toHaveProperty("data");
    });

    it("should filter by BIR status", async () => {
      const response = await request(app.getHttpServer())
        .get("/invoices")
        .set("Authorization", authToken)
        .query({ birStatus: ["ERROR"] })
        .expect(200);

      expect(response.body).toHaveProperty("data");
    });

    it("should support date range filtering", async () => {
      const response = await request(app.getHttpServer())
        .get("/invoices")
        .set("Authorization", authToken)
        .query({
          dateFrom: "2025-01-01",
          dateTo: "2025-12-31",
        })
        .expect(200);

      expect(response.body).toHaveProperty("data");
    });
  });

  describe("GET /invoices/:id", () => {
    it("should return 404 for non-existent invoice", async () => {
      await request(app.getHttpServer())
        .get("/invoices/00000000-0000-0000-0000-000000000000")
        .set("Authorization", authToken)
        .expect(404);
    });
  });

  describe("POST /invoices/:id/retry", () => {
    it("should return 404 for non-existent invoice", async () => {
      await request(app.getHttpServer())
        .post("/invoices/00000000-0000-0000-0000-000000000000/retry")
        .set("Authorization", authToken)
        .expect(404);
    });
  });

  describe("POST /invoices/quick-transmit", () => {
    it("should queue invoices for transmission", async () => {
      const response = await request(app.getHttpServer())
        .post("/invoices/quick-transmit")
        .set("Authorization", authToken)
        .expect(200);

      expect(response.body).toHaveProperty("count");
      expect(typeof response.body.count).toBe("number");
    });
  });
});

/**
 * E2E Tests for Authentication
 */
describe("AuthModule (e2e)", () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe("JWT Validation", () => {
    it("should reject invalid JWT", async () => {
      await request(app.getHttpServer())
        .get("/invoices")
        .set("Authorization", "Bearer invalid-token")
        .expect(401);
    });

    it("should reject missing Authorization header", async () => {
      await request(app.getHttpServer())
        .get("/invoices")
        .expect(401);
    });

    it("should reject malformed Authorization header", async () => {
      await request(app.getHttpServer())
        .get("/invoices")
        .set("Authorization", "InvalidFormat")
        .expect(401);
    });
  });
});

/**
 * E2E Tests for Signing Keys
 */
describe("SigningKeysController (e2e)", () => {
  let app: INestApplication;
  let authToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    authToken = "Bearer test-jwt-token";
  });

  afterAll(async () => {
    await app.close();
  });

  describe("GET /signing-keys", () => {
    it("should return list of signing keys", async () => {
      const response = await request(app.getHttpServer())
        .get("/signing-keys")
        .set("Authorization", authToken)
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
    });
  });
});

