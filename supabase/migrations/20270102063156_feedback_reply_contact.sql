-- Someone who sends feedback can leave an email address or phone number to get an answer.
-- Only administrators can read it, as with the message itself, and it is deleted with the message.
-- Run BEFORE deploying the matching code: the admin page reads the new column.
begin;
set local lock_timeout = '5s';

alter table public.site_feedback
  add column if not exists contact text
  constraint site_feedback_contact_check check (char_length(contact) between 5 and 254 and contact !~ '[[:space:][:cntrl:]]');

commit;
