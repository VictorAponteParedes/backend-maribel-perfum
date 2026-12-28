import { registerAs } from '@nestjs/config';

export default registerAs('database', () => {
  const databaseUrl = process.env.DATABASE_URL;
  const isProduction = process.env.NODE_ENV === 'production';
  const useSsl =
    Boolean(databaseUrl) || process.env.DB_SSL === 'true' || isProduction;

  return {
    type: 'postgres' as const,
    ...(databaseUrl
      ? { url: databaseUrl }
      : {
          host: process.env.DB_HOST || 'localhost',
          port: parseInt(process.env.DB_PORT || '5432', 10),
          username: process.env.DB_USERNAME || 'postgres',
          password: process.env.DB_PASSWORD || 'postgres',
          database: process.env.DB_NAME || 'maribel_perfum_db',
        }),
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    autoLoadEntities: true,
    synchronize:
      process.env.DB_SYNCHRONIZE === 'true' || !isProduction,
    logging: process.env.NODE_ENV === 'development',
  };
});
