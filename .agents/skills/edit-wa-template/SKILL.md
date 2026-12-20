---
name: edit-wa-template
description: Draft or revise a Malayalam WhatsApp message template, check its variables and rendering, and keep the code default and the document draft identical. Use when a message's wording must change.
---

# Edit a WhatsApp template

Run as `content-writer` (brief: `docs/agents/content-writer.md`). Input: a template kind from `docs/06-whatsapp-automation.md` section 5.1.

1. Read the kind's trigger (section 8), allowed variables (section 5.2) and current draft (section 6).
2. Write the new body in Malayalam.
   - Variables stay exactly as named, in braces, in English.
   - Each optional value sits on its own line with its label (`{test_date}`, `{class_place}`, `{receipt_no}` where it may be empty), because a line whose variables are all empty is removed.
   - One purpose per message; under about 600 characters; at most one link, and only the one the template needs.
   - Ends with `{branch_name}`; includes `{branch_phone}` where the student may need to call.
3. Check every `{…}` in the body is in the allowed list for that kind. An unknown variable makes saving fail.
4. Render it twice with `renderTemplate` (or the preview endpoint `EP-WA-04`): once with every value present, once with the optional values empty. Read both outputs: no broken sentence, no dangling label, no double blank line.
5. Update **both** places so they are identical: `packages/shared/src/template-defaults.ts` and the draft in `docs/06` section 6.
6. Report: the body, both rendered outputs, the character count, and the line "Owner review needed" for this template.

Remember:

- Values arrive formatted (`₹5,000`, `27-12-2026`, `9:00 AM`). Do not add a currency sign or reformat.
- Do not claim the Malayalam reads naturally. State what you checked (spelling, variables, line removal) and that tone and local usage are for the owner to judge.
- The live wording in each branch is whatever the Super Admin saved in Settings; changing the default does not change a branch that already edited its template. Say so in the report.
