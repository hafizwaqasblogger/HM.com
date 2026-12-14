@echo off
setlocal
cd /d "%~dp0"

if not exist ".env.local" (
  echo Creating .env.local with secure random local keys...
  node -e "const fs=require('fs'),c=require('crypto');fs.writeFileSync('.env.local',['DATABASE_URL=pglite://./data/hm-pgdata','APP_ENCRYPTION_KEY='+c.randomBytes(32).toString('hex'),'SESSION_COOKIE_SECRET='+c.randomBytes(32).toString('hex'),'NEXT_PUBLIC_APP_URL=http://localhost:3000','AI_DEFAULT_PROVIDER=openai','AI_DEFAULT_MODEL=gpt-4o-mini'].join('\n')+'\n');"
)

if not exist ".next\BUILD_ID" (
  echo Building HM.com production bundle...
  call npm.cmd run build
)

echo Starting HM.com on http://localhost:3000 ...
call npm.cmd run start
