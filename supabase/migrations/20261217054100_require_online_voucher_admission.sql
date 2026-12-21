-- Enable only after the clients that request admission are running.
-- Preserve the saved-response path, atomic settlement, and staff redemption.
do $migration$
declare
  definition text := pg_get_functiondef('private.book_ticket_with_payment_voucher(text,jsonb,text,uuid)'::regprocedure);
  marker constant text := $match$ select * into v from public.payment_vouchers where code=upper(p_code) for update;$match$;
  response_marker constant text := 'return saved.response;';
  gate constant text := $guard$ if not exists (
   select 1 from private.payment_voucher_booking_admission a
   where a.request_id = p_request_id and a.booking_name = p_name
     and a.actor_id is not distinct from auth.uid()
     and a.code_digest = extensions.digest(upper(p_code), 'sha256')
     and a.created_at > clock_timestamp() - interval '10 minutes'
 ) then raise exception 'Refresh checkout and try applying your voucher again.'; end if;
$guard$;
begin
  if (length(definition)-length(replace(definition,marker,''))) <> length(marker)
     or strpos(definition,response_marker)=0 or strpos(definition,response_marker)>=strpos(definition,marker) then
    raise exception 'Voucher booking function changed; review the release guard.';
  end if;
  execute replace(definition,marker,gate || marker);
end;
$migration$;
