/*
  Warnings:

  - You are about to drop the column `format` on the `Calendar` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Calendar" DROP COLUMN "format";

-- DropEnum
DROP TYPE "BookingFormat";

-- CreateTable
CREATE TABLE "SlotCapacity" (
    "calendarId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "capacity" INTEGER NOT NULL,

    CONSTRAINT "SlotCapacity_pkey" PRIMARY KEY ("calendarId","weekday","startMinute")
);

-- AddForeignKey
ALTER TABLE "SlotCapacity" ADD CONSTRAINT "SlotCapacity_calendarId_fkey" FOREIGN KEY ("calendarId") REFERENCES "Calendar"("id") ON DELETE CASCADE ON UPDATE CASCADE;
