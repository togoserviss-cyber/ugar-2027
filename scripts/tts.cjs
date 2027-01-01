// Отдельный процесс: читает ник вслух и отдаёт WAV. Включается только когда нужен, чтобы не занимать память.
const s = require("sherpa-onnx-node");
const d = process.argv[2];
const t = new s.OfflineTts({ model: { vits: { model: d + "/model.onnx", tokens: d + "/tokens.txt", dataDir: d + "/espeak-ng-data", lengthScale: 1.05 }, numThreads: 1, provider: "cpu" } });
function wav(x, rate) {
  let peak = 0.01; for (const v of x) peak = Math.max(peak, Math.abs(v));
  const g = 0.9 / peak, b = Buffer.alloc(44 + x.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.round(x[i] * g * 32767), 44 + i * 2);
  return b.toString("base64");
}
process.on("message", ({ id, text }) => {
  try { const r = t.generate({ text, sid: 0, speed: 1 }); process.send({ id, wav: wav(r.samples, r.sampleRate) }); }
  catch (e) { process.send({ id, error: String(e) }); }
});
process.on("disconnect", () => process.exit(0));
