import { recreateDatabase } from "./recreate-database";
import { getTestDatabaseUrl } from "./test-database";

export default function setup() {
  return recreateDatabase(getTestDatabaseUrl());
}
