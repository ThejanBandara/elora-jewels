import React from "react";
import { StorefrontExperience } from "@/components/StorefrontExperience";
import { getSettings, listCategories, listProducts } from "@/lib/db";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const settings = getSettings();
  const categories = listCategories(false);
  const products = listProducts({ includeHidden: false });

  return (
    <StorefrontExperience
      initialProducts={products}
      initialCategories={categories}
      settings={settings}
    />
  );
}
