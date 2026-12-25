import { recreateDatabase } from "../recreate-database";
import { getE2eDatabaseUrl } from "../test-database";

export default function setup() {
  return recreateDatabase(getE2eDatabaseUrl());
}
