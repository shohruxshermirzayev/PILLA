// Terminal so'rovlari (admin:create, admin:password uchun). Bitta readline — ketma-ket savollar bir-birining
// kiritishini "yutib" yubormaydi (tez terilganda yoki bir nechta qator birdan joylashtirilganda ham).
// Yashirin javob (parol) ekranga chiqmaydi va hech qayerga yozilmaydi.

import { createInterface, type Interface } from "node:readline";

export interface Prompter {
  ask(question: string, hidden?: boolean): Promise<string>;
  close(): void;
}

export function createPrompter(): Prompter {
  const rl: Interface = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
  const internal = rl as unknown as { _writeToOutput: (text: string) => void; output: NodeJS.WritableStream };
  const original = internal._writeToOutput.bind(rl);
  let muted = false;
  internal._writeToOutput = (text: string) => {
    if (!muted) original(text);
  };
  return {
    ask(question, hidden = false) {
      return new Promise((resolve) => {
        internal.output.write(question);
        muted = hidden;
        rl.question("", (answer) => {
          if (hidden) internal.output.write("\n");
          muted = false;
          resolve(answer);
        });
      });
    },
    close: () => rl.close(),
  };
}

/** Parolni ikki marta so'rash: mos kelmasa qayta so'raladi (ko'rinmaydigan matndagi xato harf saqlanib qolmasin). */
export async function askNewPassword(prompter: Prompter, label: string, attempts = 3): Promise<string | null> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const first = await prompter.ask(`${label}: `, true);
    const second = await prompter.ask("Parolni qayta kiriting: ", true);
    if (first === second) return first;
    console.error("Parollar mos kelmadi. Qaytadan kiriting.");
  }
  return null;
}
