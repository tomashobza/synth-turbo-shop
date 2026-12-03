"use server";

import {
  DuplicateProductError,
  createCategory,
  createProduct,
  deleteProduct,
  updateProduct,
} from "@turbo-shop/db";
import { slugify } from "@turbo-shop/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import {
  type FormState,
  fieldErrors,
  formToObject,
  productFormSchema,
  toProductInput,
} from "@/lib/forms";
import { requireAdmin } from "@/lib/session";

export async function saveProductAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const id = form.get("id");
  const parsed = productFormSchema.safeParse(formToObject(form));
  if (!parsed.success)
    return {
      status: "error",
      message: "Please fix the errors below.",
      fieldErrors: fieldErrors(parsed.error),
    };
  const input = toProductInput(parsed.data);
  let productId: string;
  try {
    if (typeof id === "string" && id) {
      const { initialStock: _ignored, ...changes } = input;
      const updated = await updateProduct(db(), id, changes);
      if (!updated) return { status: "error", message: "Product no longer exists." };
      productId = updated.id;
    } else {
      productId = (await createProduct(db(), input)).id;
    }
  } catch (error) {
    if (error instanceof DuplicateProductError) {
      return { status: "error", fieldErrors: { [error.field]: error.message } };
    }
    throw error;
  }
  revalidatePath("/products");
  redirect(`/products/${productId}?saved=1`);
}

export async function deleteProductAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = form.get("id");
  if (typeof id === "string") await deleteProduct(db(), id);
  revalidatePath("/products");
  redirect("/products?deleted=1");
}

export async function createCategoryAction(_prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const name = String(form.get("name") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  if (name.length < 2) return { status: "error", fieldErrors: { name: "Name is required" } };
  try {
    await createCategory(db(), { name, slug: slugify(name), description });
  } catch {
    return { status: "error", fieldErrors: { name: "A category with this name already exists" } };
  }
  revalidatePath("/categories");
  return { status: "success", message: `Created ${name}` };
}
