import { Hero } from "@/components/home/hero";
import { Journey } from "@/components/home/journey";
import { Modules } from "@/components/home/modules";
import { Research } from "@/components/home/research";

export default function HomePage() {
  return (
    <>
      <Hero />
      <Modules />
      <Journey />
      <Research />
    </>
  );
}
