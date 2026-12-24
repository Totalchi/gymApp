// A small, playable, silent VP8 colour sample. Never capture a camera or microphone.
module.exports = async (page) => {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    const stream = canvas.captureStream(10);
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm;codecs=vp8" });
    const parts = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    const finish = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    for (const color of ["#16496f", "#5fb7de", "#16496f"]) {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 96, 64);
      await new Promise((resolve) => setTimeout(resolve, 130));
    }
    recorder.stop();
    await finish;
    stream.getTracks().forEach((t) => t.stop());
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  });
  return { name: "test.webm", mimeType: "video/webm", buffer: Buffer.from(bytes) };
};
