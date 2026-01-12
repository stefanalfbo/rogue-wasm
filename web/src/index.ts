import init, { hello } from "rogue-wasm";

async function run() {
  await init();

  const button = document.getElementById("hello-btn");
  if (!button) {
    return;
  }

  button.addEventListener("click", () => {
    const input = document.getElementById("name-input") as HTMLInputElement | null;
    const name = input?.value?.trim() || "world";
    hello(name);
  });
}

run().catch((err) => {
  console.error("Failed to initialize wasm module", err);
});
