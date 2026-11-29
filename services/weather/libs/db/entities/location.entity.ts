import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ReportEntity } from './report.entity';

@Entity('locations')
export class LocationEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_locations' })
  id: string;

  @Column({ name: 'station_id', type: 'varchar', length: 24 })
  stationId: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  country: string | null;

  @Column({ type: 'double precision' })
  latitude: number;

  @Column({ type: 'double precision' })
  longitude: number;

  @OneToMany(() => ReportEntity, (report) => report.location)
  reports: ReportEntity[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
