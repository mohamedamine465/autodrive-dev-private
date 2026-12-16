const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('Password123!', 10);

  const users = [
    {
      email: 'admin@autodrive.ma',
      firstName: 'Nadia',
      lastName: 'Chraibi',
      phone: '+212661001122',
      driverLicenseNumber: null,
      role: 'ADMIN',
      isActive: true,
    },
    {
      email: 'agent@autodrive.ma',
      firstName: 'Karim',
      lastName: 'Benali',
      phone: '+212662334455',
      driverLicenseNumber: null,
      role: 'AGENT',
      isActive: true,
    },
    {
      email: 'youssef.alami@email.ma',
      firstName: 'Youssef',
      lastName: 'Alami',
      phone: '+212663778899',
      driverLicenseNumber: 'AB-849201',
      role: 'CLIENT',
      isActive: true,
    },
    {
      email: 'salma.berrada@email.ma',
      firstName: 'Salma',
      lastName: 'Berrada',
      phone: '+212664123456',
      driverLicenseNumber: 'CD-552109',
      role: 'CLIENT',
      isActive: true,
    },
  ];

  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash },
    });
  }

  const options = [
    {
      name: 'GPS Navigation',
      description: 'Système de navigation GPS embarqué',
      price: 30,
      pricingType: 'PER_DAY',
      isActive: true,
    },
    {
      name: 'Siège bébé',
      description: 'Siège enfant homologué',
      price: 60,
      pricingType: 'FIXED',
      isActive: true,
    },
    {
      name: 'Conducteur additionnel',
      description: 'Ajout d’un second conducteur au contrat',
      price: 100,
      pricingType: 'FIXED',
      isActive: true,
    },
    {
      name: 'Assurance confort+',
      description: 'Réduction de franchise et assistance étendue',
      price: 80,
      pricingType: 'PER_DAY',
      isActive: true,
    },
  ];

  for (const opt of options) {
    await prisma.option.upsert({
      where: { name: opt.name },
      update: {},
      create: opt,
    });
  }

  console.log('Seed terminé : 1 Admin, 1 Agent, 2 Clients et 4 options créés.');
}

main()
  .catch((e) => {
    console.error('Erreur seed :', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });