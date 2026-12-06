/**
 * Fixed full-page sample profile for template previews, static WebP thumbnails,
 * and Step 3/7 design review renders.
 */
export const FULL_SAMPLE_PROFILE = {
  profileName: 'Senior Software Engineer',
  sectionOrder: ['education', 'experience', 'projects', 'skills', 'customSections'],
  basics: {
    fullName: 'Alex Carter',
    email: 'alex.carter@example.com',
    phone: '+1 (415) 555-0148',
    location: 'San Francisco, CA',
    linkedinUrl: 'https://www.linkedin.com/in/alex-carter',
    githubUrl: 'https://github.com/alex-carter',
    portfolioUrl: 'https://alexcarter.dev',
  },
  education: [
    {
      institution: 'University of California, Berkeley',
      degree: 'B.S. in Electrical Engineering & Computer Sciences',
      location: 'Berkeley, CA',
      startDate: 'Aug 2017',
      endDate: 'May 2021',
      gpa: '3.88 / 4.0',
      enabled: true,
    },
  ],
  experience: [
    {
      company: 'Stripe',
      role: 'Senior Software Engineer',
      location: 'San Francisco, CA',
      startDate: 'Jun 2023',
      endDate: 'Present',
      enabled: true,
      bullets: [
        { text: 'Architected high-throughput ledger reconciliation service processing 45k transactions/sec at 99.99% availability.', enabled: true },
        { text: 'Reduced p99 settlement latency from 165ms to 28ms by redesigning idempotency key caching in Redis Cluster.', enabled: true },
        { text: 'Led migration of 14 payment-routing microservices to Kubernetes, cutting compute spend by 24% ($310K/yr).', enabled: true },
      ],
    },
    {
      company: 'Datadog',
      role: 'Software Engineer II',
      location: 'New York, NY',
      startDate: 'Jul 2021',
      endDate: 'May 2023',
      enabled: true,
      bullets: [
        { text: 'Built streaming log-indexing pipeline in Go and Kafka ingesting 1.8M events/sec across multi-tenant shards.', enabled: true },
        { text: 'Designed adaptive backpressure controls and automated canary rollbacks, eliminating 90% of deploy incidents.', enabled: true },
        { text: 'Mentored 4 junior engineers and authored internal runbooks adopted across 6 observability teams.', enabled: true },
      ],
    },
    {
      company: 'Cloudflare',
      role: 'Systems Engineering Intern',
      location: 'Austin, TX',
      startDate: 'May 2020',
      endDate: 'Aug 2020',
      enabled: true,
      bullets: [
        { text: 'Implemented eBPF packet-filtering prototypes in Rust & C, reducing edge proxy CPU overhead by 14%.', enabled: true },
        { text: 'Created automated benchmark harness comparing QUIC handshake latency across 12 global PoP regions.', enabled: true },
      ],
    },
  ],
  projects: [
    {
      title: 'RaftKV',
      techStack: ['Go', 'gRPC', 'RocksDB', 'Docker'],
      link: 'https://github.com/alex-carter/raftkv',
      enabled: true,
      bullets: [
        { text: 'Implemented fault-tolerant distributed key-value store with Raft leader election, log compaction, and snapshots.', enabled: true },
        { text: 'Verified linearizability under network partitions using Jepsen-style chaos testing and deterministic simulation.', enabled: true },
      ],
    },
    {
      title: 'QueryPulse',
      techStack: ['TypeScript', 'PostgreSQL', 'React'],
      link: 'https://github.com/alex-carter/querypulse',
      enabled: true,
      bullets: [
        { text: 'Built real-time Postgres EXPLAIN plan visualizer surfacing sequential-scan regressions in CI pull requests.', enabled: true },
      ],
    },
  ],
  skills: [
    { category: 'Languages', items: ['Go', 'TypeScript', 'Python', 'Rust', 'SQL', 'C'], enabled: true },
    { category: 'Infrastructure', items: ['Kubernetes', 'Docker', 'Kafka', 'Redis', 'Terraform', 'AWS'], enabled: true },
    { category: 'Frameworks & Tools', items: ['React', 'Node.js', 'PostgreSQL', 'gRPC', 'Prometheus'], enabled: true },
  ],
  customSections: [
    {
      sectionTitle: 'Awards & Leadership',
      enabled: true,
      items: [
        {
          title: 'UC Berkeley EECS Teaching Assistant',
          subtitle: 'CS 162 Operating Systems',
          date: 'Jan 2020 - May 2021',
          bullets: [
            { text: 'Taught weekly discussion sections for 60 students and redesigned Pintos file-system grading harness.', enabled: true },
          ],
          enabled: true,
        },
      ],
    },
  ],
};

/**
 * Dense resume profile (~55+ lines) used to verify dense packing & page-count
 * comparison across templates.
 */
export const DENSE_SAMPLE_PROFILE = {
  ...FULL_SAMPLE_PROFILE,
  profileName: 'Principal Distributed Systems Engineer (Dense)',
  experience: [
    ...FULL_SAMPLE_PROFILE.experience,
    {
      company: 'HashiCorp',
      role: 'Distributed Systems Intern',
      location: 'San Francisco, CA',
      startDate: 'May 2019',
      endDate: 'Aug 2019',
      enabled: true,
      bullets: [
        { text: 'Added gossip-protocol membership health telemetry and Prometheus metrics exporters in Consul.', enabled: true },
        { text: 'Reduced cluster convergence time by 32% during simulated 500-node rolling upgrades.', enabled: true },
      ],
    },
  ],
  projects: [
    ...FULL_SAMPLE_PROFILE.projects,
    {
      title: 'EdgeCache',
      techStack: ['Rust', 'Tokio', 'HTTP/3'],
      link: 'https://github.com/alex-carter/edgecache',
      enabled: true,
      bullets: [
        { text: 'Built lock-free LRU HTTP cache sustaining 220k req/sec on a single NVMe node with zero-copy I/O.', enabled: true },
        { text: 'Integrated Prometheus histogram instrumentation and graceful drain hooks for zero-downtime restarts.', enabled: true },
      ],
    },
  ],
  skills: [
    ...FULL_SAMPLE_PROFILE.skills,
    { category: 'Core Concepts', items: ['Distributed Consensus', 'Storage Engines', 'eBPF', 'Observability'], enabled: true },
  ],
};

/**
 * Expected intact tokens for the ATS kerning stress check.
 * Includes uppercase/lowercase pairs prone to TeX font kerning splits (Yo, To, Ty, Va, Wa, AV, Vo, AW, etc.).
 */
export const KERNING_STRESS_TOKENS = [
  'New',
  'York',
  'Tokyo',
  'Young',
  'Yosemite',
  'Toyota',
  'Waymo',
  'Wolfram',
  'Vox',
  'AWS',
  'Typescript',
  'Python',
  'Tableau',
  'Yahoo',
  'Yoga',
  'To',
  'Ty',
  'Va',
  'Wa',
  'AV',
  'Tyler',
  'Vance',
  'Valley',
  'Waterloo',
  'WolframVault',
];

/**
 * Kerning stress profile used to detect word splitting during ATS PDF text extraction.
 */
export const KERNING_STRESS_PROFILE = {
  profileName: 'ATS Kerning Stress Profile',
  sectionOrder: ['education', 'experience', 'projects', 'skills', 'customSections'],
  basics: {
    fullName: 'Tyler Vance',
    email: 'tyler.vance@yahoo.com',
    phone: '+1 (415) 555-0192',
    location: 'New York, NY',
    linkedinUrl: 'https://www.linkedin.com/in/tyler-vance',
    githubUrl: 'https://github.com/tyler-vance',
    portfolioUrl: 'https://waymo-labs.dev',
  },
  education: [
    {
      institution: 'University of Tokyo & Yosemite Valley Institute',
      degree: 'B.S. in Applied Physics To Systems',
      location: 'Tokyo, Japan',
      startDate: 'Sep 2018',
      endDate: 'May 2022',
      gpa: '3.9 / 4.0',
      enabled: true,
    },
  ],
  experience: [
    {
      company: 'Waymo',
      role: 'Senior Systems Engineer',
      location: 'New York, NY',
      startDate: 'Jun 2023',
      endDate: 'Present',
      enabled: true,
      bullets: [
        { text: 'Built Toyota AV telemetry pipelines in Typescript and Python deployed on AWS.', enabled: true },
        { text: 'Integrated Wolfram symbolic solvers with Tableau dashboards for Young researchers.', enabled: true },
      ],
    },
    {
      company: 'Vox Media',
      role: 'Platform Engineer',
      location: 'Waterloo, WA',
      startDate: 'Jul 2021',
      endDate: 'May 2023',
      enabled: true,
      bullets: [
        { text: 'Migrated Yahoo search microservices To edge clusters, optimizing Ty and Va rendering.', enabled: true },
        { text: 'Launched Yoga studio scheduling APIs serving AV and Wa partner hubs.', enabled: true },
      ],
    },
  ],
  projects: [
    {
      title: 'WolframVault',
      techStack: ['Typescript', 'Python', 'AWS', 'Tableau'],
      link: 'https://github.com/tyler-vance/wolframvault',
      enabled: true,
      bullets: [
        { text: 'Automated Tokyo To New York transit analytics using Waymo and Toyota sensor feeds.', enabled: true },
      ],
    },
  ],
  skills: [
    { category: 'Languages', items: ['Typescript', 'Python', 'Wolfram', 'Wa'], enabled: true },
    { category: 'Platforms', items: ['AWS', 'Tableau', 'Yahoo', 'Vox'], enabled: true },
  ],
  customSections: [
    {
      sectionTitle: 'Community & Workshops',
      enabled: true,
      items: [
        {
          title: 'Young Engineers Yoga & AV Forum',
          subtitle: 'Yosemite Valley Chapter',
          date: 'Jan 2022 - May 2023',
          bullets: [
            { text: 'Hosted workshops To compare Waymo, Toyota, and Vox tooling in New York and Tokyo.', enabled: true },
          ],
          enabled: true,
        },
      ],
    },
  ],
};
