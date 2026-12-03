import 'dotenv/config'
import { readFile } from 'node:fs/promises'
import { parse } from 'csv-parse/sync'
import postgres from 'postgres'

const url = process.env.NUXT_DATABASE_URL
if (!process.argv[2] || !url) throw new Error('NUXT_DATABASE_URL을 설정하고 행정안전부 법정동 월간 CSV 경로를 입력하세요.')
const bytes = await readFile(process.argv[2])
let content
try {
  content = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
} catch {
  content = new TextDecoder('euc-kr').decode(bytes)
}
const records = parse(content, { columns: true, bom: true, skip_empty_lines: true, trim: true })
const { districts } = JSON.parse(await readFile(new URL('../shared/data/regions.json', import.meta.url), 'utf8'))
const target = new Set(Object.keys(districts))
const groups = new Map()
for (const r of records) {
  const code = r['법정동코드']
  if (!/^\d{10}$/.test(code)) throw new Error('법정동코드 형식을 확인하세요.')
  const region = code.slice(0, 5)
  if (!target.has(region)) continue
  const month = r['기준연월']?.replace(/[-. ]/g, '')
  const residents = Number(r['계']?.replaceAll(',', ''))
  if (!/^\d{4}(0[1-9]|1[0-2])$/.test(month) || !r['계'] || !Number.isSafeInteger(residents) || residents < 0) throw new Error('인구수 또는 기준연월 오류')
  const key = region + month
  if (!groups.has(key)) groups.set(key, { region, month, areas: new Map() })
  const areas = groups.get(key).areas
  if (areas.has(code)) throw new Error('중복 법정동코드')
  areas.set(code, residents)
}
if (!groups.size) throw new Error('전국 지역 코드와 일치하는 인구 행이 없습니다.')
const client = postgres(url, { max: 1, prepare: false })
try {
  await client.begin(async (sql) => {
    for (const { region, month, areas } of groups.values()) {
      // Prefer the published county total. When only detailed records exist,
      // include a town aggregate once or sum its constituent villages.
      const totals = new Map()
      for (const [code, count] of areas) {
        const town = code.slice(0, 8)
        totals.set(town, (totals.get(town) ?? 0) + count)
      }
      let residents = 0
      for (const [town, count] of totals) residents += areas.get(town + '00') ?? count
      residents = areas.get(region + '00000') ?? residents
      await sql`insert into population_monthly (region, month, residents) values (${region}, ${month}, ${residents})
        on conflict (region, month) do update set residents = excluded.residents`
    }
  })
  console.log(groups.size + '개 시군구·기준월 반영')
} finally {
  await client.end()
}
