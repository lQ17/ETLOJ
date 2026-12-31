import { Test } from "@nestjs/testing";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import request from "supertest";
import { HardwareController } from "./hardware.controller";
import { HardwareService } from "./hardware.service";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { OptionalJwtGuard } from "../auth/optional-jwt.guard";

describe("HardwareController authorization and validation", () => {
  let app: INestApplication;
  let authedUser: { id: number; role: string } | null = null;

  const service = {
    listMissions: jest.fn().mockResolvedValue({ missions: [] }),
    getMission: jest.fn().mockResolvedValue({ mission: { key: "NOT" } }),
    getProgress: jest.fn().mockResolvedValue({ completedKeys: [], items: [] }),
    saveDraft: jest.fn().mockResolvedValue({ missionKey: "NOT", savedAt: new Date().toISOString() }),
    syncProgress: jest.fn().mockResolvedValue({ completedKeys: [], items: [], verifiedPassed: [] }),
    submit: jest.fn().mockResolvedValue({ passed: true, nandCount: 1, newBest: true }),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [HardwareController],
      providers: [{ provide: HardwareService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: any) => {
          if (!authedUser) return false;
          ctx.switchToHttp().getRequest().user = authedUser;
          return true;
        },
      })
      .overrideGuard(OptionalJwtGuard)
      .useValue({
        canActivate: (ctx: any) => {
          ctx.switchToHttp().getRequest().user = authedUser;
          return true;
        },
      })
      .compile();

    app = module.createNestApplication();
    app.setGlobalPrefix("api");
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    authedUser = { id: 42, role: "USER" };
  });

  it("allows anonymous access to missions list and detail", async () => {
    authedUser = null;
    await request(app.getHttpServer()).get("/api/hardware/missions").expect(200);
    await request(app.getHttpServer()).get("/api/hardware/missions/NOT").expect(200);
    expect(service.listMissions).toHaveBeenCalledWith(undefined);
    expect(service.getMission).toHaveBeenCalledWith("NOT", undefined);
  });

  it("rejects unauthenticated access to protected endpoints", async () => {
    authedUser = null;
    await request(app.getHttpServer()).get("/api/hardware/progress").expect(403);
    await request(app.getHttpServer()).put("/api/hardware/progress/NOT").send({ savedCode: "x" }).expect(403);
    await request(app.getHttpServer()).post("/api/hardware/progress/sync").send({ items: [] }).expect(403);
    await request(app.getHttpServer()).post("/api/hardware/submissions").send({ missionKey: "NOT", code: "x" }).expect(403);
  });

  it("rejects empty or oversized submission payloads with 400", async () => {
    await request(app.getHttpServer()).post("/api/hardware/submissions").send({ missionKey: "NOT", code: "" }).expect(400);
    await request(app.getHttpServer())
      .post("/api/hardware/submissions")
      .send({ missionKey: "NOT", code: "a".repeat(70000) })
      .expect(400);
    await request(app.getHttpServer())
      .put("/api/hardware/progress/NOT")
      .send({ savedCode: "a".repeat(70000) })
      .expect(400);
    expect(service.submit).not.toHaveBeenCalled();
  });

  it("strips forged score/completed/bestNand/passed fields via ValidationPipe whitelist", async () => {
    const validCode = "module NOT (input a, output y);\n  NAND u0 (.a(a), .b(a), .y(y));\nendmodule";
    await request(app.getHttpServer())
      .post("/api/hardware/submissions")
      .send({
        missionKey: "NOT",
        code: validCode,
        passed: true,
        bestNand: 0,
        completed: true,
        score: 999,
      })
      .expect(201);

    expect(service.submit).toHaveBeenCalledWith(42, {
      missionKey: "NOT",
      code: validCode,
    });

    await request(app.getHttpServer())
      .put("/api/hardware/progress/NOT")
      .send({ savedCode: "draft", completed: true, bestNand: 0 })
      .expect(200);
    expect(service.saveDraft).toHaveBeenCalledWith(42, "NOT", { savedCode: "draft" });
  });
});
