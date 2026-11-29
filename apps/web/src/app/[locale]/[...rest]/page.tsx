import { notFound } from "next/navigation";

// Til prefiksi to'g'ri, lekin sahifa mavjud bo'lmagan manzillar shu yerga tushadi
// va tarjima qilingan "topilmadi" sahifasini ko'rsatadi.
export default function CatchAllPage() {
  notFound();
}
