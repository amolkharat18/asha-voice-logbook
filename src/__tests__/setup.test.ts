describe("Stage 0 project setup", () => {
  it("runs Jest with TypeScript and jest-expo", () => {
    const expectedModels = {
      transcribe: "gemini-transcribe-live-1",
      extract: "gemini-3.5-flash-lite",
    };

    expect(expectedModels.transcribe).toBe("gemini-transcribe-live-1");
    expect(expectedModels.extract).toBe("gemini-3.5-flash-lite");
  });
});
