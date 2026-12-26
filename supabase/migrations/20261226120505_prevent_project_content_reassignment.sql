-- Prevent a collaborator from reassigning project files or messages to a
-- different owner/project through an otherwise-authorized UPDATE.
CREATE OR REPLACE FUNCTION private.prevent_project_content_reassignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $function$
BEGIN
  IF NEW.owner_id IS DISTINCT FROM OLD.owner_id
     OR NEW.project_id IS DISTINCT FROM OLD.project_id THEN
    RAISE EXCEPTION 'Project content owner and project cannot be changed'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_project_content_reassignment() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS project_files_prevent_reassignment ON public.project_files;
CREATE TRIGGER project_files_prevent_reassignment
BEFORE UPDATE ON public.project_files
FOR EACH ROW EXECUTE FUNCTION private.prevent_project_content_reassignment();

DROP TRIGGER IF EXISTS project_messages_prevent_reassignment ON public.project_messages;
CREATE TRIGGER project_messages_prevent_reassignment
BEFORE UPDATE ON public.project_messages
FOR EACH ROW EXECUTE FUNCTION private.prevent_project_content_reassignment();
