# Engine Manifesto
- KL-01–KL-06 must be observed.
- No raw URL.createObjectURL outside blobManager.
- Worker concurrency limits: 2 mobile, 3 desktop (KL-02, enforced by WorkerOrchestrator).
- See `.agents/rules/workers-pwa.md` for full worker & EngineLoader standards.
