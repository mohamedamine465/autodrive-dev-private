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

  const vehicles = [
    {
      brand: 'Dacia',
      model: 'Sandero',
      year: 2024,
      plateNumber: '24150-A-40',
      category: 'CITADINE',
      fuelType: 'ESSENCE',
      transmission: 'MANUELLE',
      seats: 5,
      dailyPrice: 250,
      mileage: 18400,
      status: 'DISPONIBLE',
      imageUrl: '/images/vehicles/dacia-sandero.webp',
      description:
        'Citadine économique et maniable, climatisée avec connectivité Bluetooth, idéale pour les trajets urbains.',
    },
    {
      brand: 'Dacia',
      model: 'Duster',
      year: 2024,
      plateNumber: '12458-A-40',
      category: 'SUV',
      fuelType: 'DIESEL',
      transmission: 'MANUELLE',
      seats: 5,
      dailyPrice: 420,
      mileage: 24500,
      status: 'DISPONIBLE',
      imageUrl: '/images/vehicles/dacia-duster.png',
      description:
        'SUV robuste et spacieux à faible consommation diesel, adapté aux escapades familiales et longs parcours.',
    },
    {
      brand: 'Renault',
      model: 'Clio 5',
      year: 2025,
      plateNumber: '33109-B-40',
      category: 'CITADINE',
      fuelType: 'DIESEL',
      transmission: 'MANUELLE',
      seats: 5,
      dailyPrice: 290,
      mileage: 11200,
      status: 'DISPONIBLE',
      imageUrl: '/images/vehicles/renault-clio-5.jpg',
      description:
        'Citadine polyvalente dotée d’un écran tactile multimédia, radar de recul et régulateur de vitesse.',
    },
    {
      brand: 'Peugeot',
      model: '2008',
      year: 2025,
      plateNumber: '58210-A-40',
      category: 'SUV',
      fuelType: 'HYBRIDE',
      transmission: 'AUTOMATIQUE',
      seats: 5,
      dailyPrice: 560,
      mileage: 9600,
      status: 'DISPONIBLE',
      imageUrl: '/images/vehicles/peugeot-2008.png',
      description:
        'SUV compact hybride avec boîte automatique souple, cockpit digital i-Cockpit et aides à la conduite.',
    },
    {
      brand: 'Volkswagen',
      model: 'Passat',
      year: 2024,
      plateNumber: '61042-D-40',
      category: 'BERLINE',
      fuelType: 'DIESEL',
      transmission: 'AUTOMATIQUE',
      seats: 5,
      dailyPrice: 680,
      mileage: 21900,
      status: 'DISPONIBLE',
      imageUrl: '/images/vehicles/vw-passat.webp',
      description:
        'Berline routière confortable à boîte DSG, grand coffre et insonorisation soignée pour déplacements professionnels.',
    },
    {
      brand: 'Mercedes',
      model: 'Classe C',
      year: 2025,
      plateNumber: '90015-A-40',
      category: 'LUXE',
      fuelType: 'HYBRIDE',
      transmission: 'AUTOMATIQUE',
      seats: 5,
      dailyPrice: 1150,
      mileage: 7800,
      status: 'DISPONIBLE',
      imageUrl: '/images/vehicles/mercedes-classe-c.jpg',
      description:
        'Berline de prestige aux finitions cuir, boîte automatique 9G-TRONIC, toit ouvrant et confort haut de gamme.',
    },
  ];

  for (const v of vehicles) {
    await prisma.vehicle.upsert({
      where: { plateNumber: v.plateNumber },
      update: { imageUrl: v.imageUrl },
      create: v,
    });
  }

  console.log('Seed terminé : 1 Admin, 1 Agent, 2 Clients, 4 options et 6 véhicules créés.');
}

main()
  .catch((e) => {
    console.error('Erreur seed :', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });