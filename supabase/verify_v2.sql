-- Pemeriksaan di SQL Editor sesudah migrasi. Semua data simulasi dibatalkan.
begin;
do $$
declare
    link text := 'palomba-check-' || gen_random_uuid()::text;
    j jsonb;
    kids jsonb;
    n int;
    i int;
begin
    if has_table_privilege('anon','public.raw_posts','SELECT')
        or has_table_privilege('authenticated','public.admin_actions','SELECT')
        or has_function_privilege('anon','public.palomba_claim(text,timestamptz)','EXECUTE') then
        raise exception 'Akses publik belum dibatasi';
    end if;
    insert into public.raw_posts(link_ig,payload) values(link,'{}');
    j := public.palomba_claim(link);
    select jsonb_agg(jsonb_build_object('key',v::text,'data','{}'::jsonb)) into kids
        from generate_series(1,8) as v;
    if j is null or not public.palomba_finish((j->>'id')::uuid,(j->>'claim_id')::uuid,'done',null,'check',kids) then
        raise exception 'Pekerjaan induk gagal';
    end if;
    for i in 1..8 loop
        j := public.palomba_claim(link);
        if j is null or not public.palomba_finish((j->>'id')::uuid,(j->>'claim_id')::uuid,
            case when i<=3 then 'retry' else 'done' end,null,'check','[]') then
            raise exception 'Cabang gagal';
        end if;
    end loop;
    if (public.palomba_queue_counts(link)->>'pending')::int <> 3 then
        raise exception 'Jumlah retry tidak sesuai';
    end if;
    update public.extraction_jobs set available_at=now()
        where post_id=(j->>'post_id')::uuid and status='retry';
    for i in 1..3 loop
        j := public.palomba_claim(link);
        if j is null or (j->>'attempts')::int <> 2 then raise exception 'Retry keliru'; end if;
        perform public.palomba_finish((j->>'id')::uuid,(j->>'claim_id')::uuid,'done',null,'check','[]');
    end loop;
    select count(*) into n from public.extraction_jobs where post_id=(j->>'post_id')::uuid
        and branch<>'' and status='done';
    if n<>8 or public.palomba_claim(link) is not null then raise exception 'Cabang hilang atau terulang'; end if;
end;
$$;
select 'OK · 8 cabang, 3 retry, akses terbatas' as hasil;
rollback;
