import "server-only";
import { getDb } from "@turbo-shop/db";

export const db = () => getDb();
