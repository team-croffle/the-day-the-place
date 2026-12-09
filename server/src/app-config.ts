import { ConfigModule } from '@nestjs/config';

/** API와 카탈로그 작업자가 같은 순서로 .env를 읽게 한다. */
export const appConfig = ConfigModule.forRoot({
  isGlobal: true,
  cache: true,
  envFilePath: ['.env.local', '.env'],
  expandVariables: true,
});
