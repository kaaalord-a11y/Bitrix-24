// Интеграционные проверки сессий и прав
// Запуск из корня репозитория
// node qa/integration/session-tests.cjs
// Нужен запущенный backend doska и PostgreSQL
// Скрипт создает тестовых пользователей и рабочие пространства

const path = require('node:path')
const fs = require('node:fs')
const { createRequire } = require('node:module')

const backendRequire = createRequire(
  path.join(__dirname, '..', '..', 'backend', 'doska-backend', 'package.json')
)
const { Pool } = backendRequire('pg')

const BASE = (process.env.BASE_URL ?? 'http://localhost:3000/api').replace(/\/+$/, '')
const PG = process.env.DATABASE_URL ?? 'postgresql://postgres@127.0.0.1:55432/bitrix24_integration'
const stamp = Date.now()
const results = []
const state = {}

const users = {
  a: { email: `qa.int.a.${stamp}@example.com`, password: 'Passw0rd123', name: 'QA User A' },
  b: { email: `qa.int.b.${stamp}@example.com`, password: 'Passw0rd123', name: 'QA User B' },
  c: { email: `qa.int.c.${stamp}@example.com`, password: 'Passw0rd123', name: 'QA User C' }
}

async function call(method, route, options = {}) {
  const headers = { Accept: 'application/json', ...(options.headers ?? {}) }
  let body
  if (options.body !== undefined) {
    body = JSON.stringify(options.body)
    headers['Content-Type'] = 'application/json'
  }
  if (options.token) headers.Authorization = `Bearer ${options.token}`
  const res = await fetch(BASE + route, { method, headers, body })
  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = null
  }
  return { status: res.status, json, text, headers: res.headers }
}

function expectStatus(res, allowed, label) {
  const list = Array.isArray(allowed) ? allowed : [allowed]
  if (!list.includes(res.status)) {
    throw new Error(`${label} ожидали ${list.join(' или ')} получили ${res.status} ${res.text.slice(0, 180)}`)
  }
}

async function check(id, name, fn) {
  try {
    await fn()
    results.push({ id, name, status: 'PASS' })
    console.log(`PASS ${id} ${name}`)
  } catch (error) {
    results.push({ id, name, status: 'FAIL', error: error.message })
    console.log(`FAIL ${id} ${name} ${error.message}`)
  }
}

function blocked(id, name, reason) {
  results.push({ id, name, status: 'BLOCKED', error: reason })
  console.log(`BLOCKED ${id} ${name} ${reason}`)
}

async function register(user) {
  return call('POST', '/auth/register', { body: user })
}

async function login(user) {
  const res = await call('POST', '/auth/login', {
    body: { email: user.email, password: user.password }
  })
  expectStatus(res, 200, 'login')
  if (!res.json?.token) throw new Error('токена нет')
  return res.json.token
}

async function main() {
  console.log(`Интеграционные проверки ${BASE}`)
  const pool = new Pool({ connectionString: PG })

  const regA = await register(users.a)
  expectStatus(regA, 201, 'register A')
  const regB = await register(users.b)
  expectStatus(regB, 201, 'register B')
  const regC = await register(users.c)
  expectStatus(regC, 201, 'register C')
  const idA = regA.json.user.id
  const idB = regB.json.user.id
  const idC = regC.json.user.id

  const org = await pool.query(
    `INSERT INTO organizations (name, slug) VALUES ($1, $2) RETURNING id`,
    ['QA Integration', `qa-int-${stamp}`]
  )
  const orgId = org.rows[0].id

  async function makeWorkspace(ownerId, name) {
    const ws = await pool.query(
      `INSERT INTO workspaces (organization_id, name, created_by, is_default)
       VALUES ($1, $2, $3, true) RETURNING id`,
      [orgId, name, ownerId]
    )
    const wsId = ws.rows[0].id
    await pool.query(
      `INSERT INTO workspace_members (workspace_id, user_id, role, added_by)
       VALUES ($1, $2, 'owner', $2)`,
      [wsId, ownerId]
    )
    return wsId
  }

  const wsA = await makeWorkspace(idA, 'QA workspace A')
  const wsB = await makeWorkspace(idB, 'QA workspace B')

  const tokenA = await login(users.a)
  const tokenB = await login(users.b)
  const tokenC = await login(users.c)
  state.tokenA = tokenA
  state.tokenB = tokenB
  state.tokenC = tokenC
  state.wsA = wsA
  state.wsB = wsB
  state.emailA = users.a.email
  state.emailB = users.b.email
  state.passwordA = users.a.password
  state.passwordB = users.b.password

  const createA = await call('POST', '/boards', {
    token: tokenA,
    body: { workspace_id: wsA, title: `QA board A ${stamp}` }
  })
  expectStatus(createA, 201, 'create board A')
  const boardA = createA.json.board.id
  state.boardA = boardA

  // 1 Интеграция frontend и backend
  await check('INT-01', 'health отвечает 200', async () => {
    const res = await call('GET', '/health')
    expectStatus(res, 200, 'health')
    if (res.json?.status !== 'ok') throw new Error(`status ${res.json?.status}`)
  })

  await check('INT-02', 'CORS разрешает 5173', async () => {
    const res = await fetch(BASE + '/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5173',
        'Access-Control-Request-Method': 'GET'
      }
    })
    const allow = res.headers.get('access-control-allow-origin')
    if (allow !== 'http://localhost:5173') {
      throw new Error(`allow origin ${allow}`)
    }
  })

  await check('INT-03', 'CORS отклоняет чужой origin', async () => {
    const res = await fetch(BASE + '/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://evil.example.com',
        'Access-Control-Request-Method': 'GET'
      }
    })
    const allow = res.headers.get('access-control-allow-origin')
    if (allow === 'http://evil.example.com' || allow === '*') {
      throw new Error(`разрешен чужой origin ${allow}`)
    }
  })

  await check('INT-04', 'ответы API в JSON', async () => {
    const res = await call('GET', '/health')
    const type = res.headers.get('content-type') ?? ''
    if (!type.includes('application/json')) throw new Error(`content type ${type}`)
  })

  blocked('INT-05', 'frontend открывается на 5173', 'в репозитории нет frontend кода')

  // 2 Несколько пользователей одновременно
  await check('MULTI-01', 'одновременная регистрация 5 пользователей', async () => {
    const batch = Array.from({ length: 5 }, (_, i) => ({
      email: `qa.int.multi.${stamp}.${i}@example.com`,
      password: 'Passw0rd123',
      name: `QA Multi ${i}`
    }))
    const res = await Promise.all(batch.map((u) => register(u)))
    const bad = res.filter((r) => r.status !== 201)
    if (bad.length) throw new Error(`не 201 у ${bad.length} из 5`)
    const ids = new Set(res.map((r) => r.json.user.id))
    if (ids.size !== 5) throw new Error('id повторяются')
  })

  await check('MULTI-02', 'одновременный вход одного пользователя 10 раз', async () => {
    const res = await Promise.all(
      Array.from({ length: 10 }, () =>
        call('POST', '/auth/login', {
          body: { email: users.a.email, password: users.a.password }
        })
      )
    )
    const bad = res.filter((r) => r.status !== 200 || !r.json?.token)
    if (bad.length) throw new Error(`неудачных входов ${bad.length}`)
  })

  await check('MULTI-03', 'гонка регистрации одного email', async () => {
    const email = `qa.int.race.${stamp}@example.com`
    const res = await Promise.all(
      Array.from({ length: 5 }, () =>
        register({ email, password: 'Passw0rd123', name: 'QA Race' })
      )
    )
    const created = res.filter((r) => r.status === 201).length
    const conflict = res.filter((r) => r.status === 409).length
    if (created !== 1 || conflict !== 4) {
      throw new Error(`создано ${created} конфликтов ${conflict}`)
    }
  })

  await check('MULTI-04', 'два пользователя создают доски одновременно', async () => {
    const [ra, rb] = await Promise.all([
      call('POST', '/boards', { token: tokenA, body: { workspace_id: wsA, title: 'QA A parallel' } }),
      call('POST', '/boards', { token: tokenB, body: { workspace_id: wsB, title: 'QA B parallel' } })
    ])
    expectStatus(ra, 201, 'board A')
    expectStatus(rb, 201, 'board B')
    if (ra.json.board.ownerId !== idA) throw new Error('owner A неверный')
    if (rb.json.board.ownerId !== idB) throw new Error('owner B неверный')
  })

  await check('MULTI-05', 'каждый видит только свои workspace', async () => {
    const ra = await call('GET', '/workspaces', { token: tokenA })
    const rb = await call('GET', '/workspaces', { token: tokenB })
    expectStatus(ra, 200, 'workspaces A')
    expectStatus(rb, 200, 'workspaces B')
    const idsA = ra.json.workspaces.map((w) => w.id)
    const idsB = rb.json.workspaces.map((w) => w.id)
    if (!idsA.includes(wsA) || idsA.includes(wsB)) throw new Error('A видит чужие workspace')
    if (!idsB.includes(wsB) || idsB.includes(wsA)) throw new Error('B видит чужие workspace')
  })

  // 3 Права на доску
  await check('PERM-01', 'без токена доска недоступна', async () => {
    const res = await call('GET', `/boards/${boardA}`)
    expectStatus(res, 401, 'board no token')
  })

  await check('PERM-02', 'битый токен отклоняется', async () => {
    const res = await call('GET', `/boards/${boardA}`, { token: 'abc.def.ghi' })
    expectStatus(res, 401, 'board bad token')
  })

  await check('PERM-03', 'владелец читает свою доску', async () => {
    const res = await call('GET', `/boards/${boardA}`, { token: tokenA })
    expectStatus(res, 200, 'owner board')
    if (res.json?.board?.id !== boardA) throw new Error('не та доска')
  })

  await check('PERM-04', 'чужой пользователь не читает доску', async () => {
    const res = await call('GET', `/boards/${boardA}`, { token: tokenB })
    expectStatus(res, 404, 'foreign board')
    if (/title|ownerId|objects/i.test(res.text)) throw new Error('ответ раскрывает данные')
  })

  await check('PERM-05', 'чужой пользователь не создает доску в чужом workspace', async () => {
    const res = await call('POST', '/boards', {
      token: tokenB,
      body: { workspace_id: wsA, title: 'QA hack' }
    })
    expectStatus(res, 403, 'foreign workspace')
  })

  await check('PERM-06', 'чужой пользователь не меняет чужую доску', async () => {
    const res = await call('PATCH', `/boards/${boardA}`, {
      token: tokenB,
      body: { title: 'QA hacked' }
    })
    if (res.status !== 403 && res.status !== 404) {
      throw new Error(`ожидали 403 или 404 получили ${res.status}`)
    }
  })

  await check('PERM-07', 'API редактирования доски существует', async () => {
    const res = await call('PATCH', `/boards/${boardA}`, {
      token: tokenA,
      body: { title: 'QA renamed' }
    })
    if (res.status === 404) throw new Error('маршрута PATCH board нет')
    expectStatus(res, 200, 'owner patch')
  })

  // 4 Отзыв доступа при открытой сессии
  await pool.query(
    `INSERT INTO board_members (board_id, user_id, role, expires_at)
     VALUES ($1, $2, 'viewer', now() + interval '1 hour')`,
    [boardA, idB]
  )

  await check('REVOKE-01', 'доступ выдан на час', async () => {
    const res = await call('GET', `/boards/${boardA}`, { token: tokenB })
    expectStatus(res, 200, 'member board')
  })

  await pool.query(
    `UPDATE board_members SET expires_at = now() - interval '1 minute'
     WHERE board_id = $1 AND user_id = $2`,
    [boardA, idB]
  )

  await check('REVOKE-02', 'истекший доступ отзывается сразу без перелогина', async () => {
    const res = await call('GET', `/boards/${boardA}`, { token: tokenB })
    expectStatus(res, 404, 'expired member')
  })

  await pool.query(
    `INSERT INTO workspace_members (workspace_id, user_id, role, added_by)
     VALUES ($1, $2, 'member', $3)`,
    [wsB, idC, idB]
  )

  await check('REVOKE-03', 'участник workspace создает доску до отзыва', async () => {
    const res = await call('POST', '/boards', {
      token: tokenC,
      body: { workspace_id: wsB, title: 'QA member board' }
    })
    expectStatus(res, 201, 'member create')
  })

  await pool.query(`DELETE FROM workspace_members WHERE workspace_id = $1 AND user_id = $2`, [wsB, idC])

  await check('REVOKE-04', 'после удаления из workspace создание доски запрещено', async () => {
    const res = await call('POST', '/boards', {
      token: tokenC,
      body: { workspace_id: wsB, title: 'QA after remove' }
    })
    expectStatus(res, 403, 'removed member')
  })

  await check('REVOKE-05', 'список workspace обновился без перелогина', async () => {
    const res = await call('GET', '/workspaces', { token: tokenC })
    expectStatus(res, 200, 'workspaces after remove')
    const ids = res.json.workspaces.map((w) => w.id)
    if (ids.includes(wsB)) throw new Error('удаленный workspace все еще виден')
  })

  await pool.query(`UPDATE users SET status = 'blocked' WHERE id = $1`, [idB])

  await check('REVOKE-06', 'заблокированный пользователь теряет доступ по старому токену', async () => {
    const res = await call('GET', '/workspaces', { token: tokenB })
    expectStatus(res, 401, 'blocked user')
  })

  await pool.query(`UPDATE users SET status = 'active' WHERE id = $1`, [idB])

  blocked('REVOKE-07', 'выход отзывает токен', 'в API нет logout и нет черного списка токенов')

  // 5 Восстановление после потери соединения
  blocked('RECON-01', 'frontend повторяет запрос после обрыва', 'в репозитории нет frontend кода')
  blocked('RECON-02', 'backend отвечает после рестарта базы', 'проверяется отдельно остановкой PostgreSQL')

  await pool.end()

  fs.writeFileSync(path.join(__dirname, 'state.json'), JSON.stringify(state, null, 2))
  const failed = results.filter((r) => r.status === 'FAIL')
  const blockedList = results.filter((r) => r.status === 'BLOCKED')
  console.log(`Итог PASS ${results.length - failed.length - blockedList.length} FAIL ${failed.length} BLOCKED ${blockedList.length}`)
  fs.writeFileSync(
    path.join(__dirname, 'results.json'),
    JSON.stringify({ base: BASE, stamp, results }, null, 2)
  )
  if (failed.length) process.exitCode = 1
}

main().catch((error) => {
  console.error('Проверки не выполнились', error.message)
  process.exitCode = 1
})
