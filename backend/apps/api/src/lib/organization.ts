import { prisma } from '@connected-care/db';

/**
 * Deletes an organisation and everything under it.
 *
 * The schema cascades from the organisation to its beds, wards and chambers,
 * but admissions, bed transfers and appointments point at those with RESTRICT
 * keys. Those are right when one bed or chamber is deleted -- they keep its
 * history from vanishing -- and they are checked row by row in the middle of
 * the cascade, so a plain delete failed for any clinic that had ever admitted a
 * patient, moved one between beds or booked an appointment. The rows that hold
 * those keys go first, in one transaction with the organisation itself.
 *
 * Journal lines hold such a key on their account. The cascade reaches the
 * accounts before it reaches the entries that own the lines, so the entries
 * go first too.
 */
export async function deleteOrganization(id: string) {
  await prisma.$transaction(async (tx) => {
    await tx.bedTransfer.deleteMany({
      where: { OR: [{ admission: { organizationId: id } }, { fromBed: { organizationId: id } }, { toBed: { organizationId: id } }] },
    });
    await tx.admission.deleteMany({ where: { OR: [{ organizationId: id }, { bed: { organizationId: id } }, { ward: { organizationId: id } }] } });
    await tx.appointment.deleteMany({ where: { chamber: { organizationId: id } } });
    await tx.journalEntry.deleteMany({ where: { organizationId: id } });
    await tx.organization.delete({ where: { id } });
  });
}
