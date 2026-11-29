import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { LocationEntity } from './location.entity';

@Entity('reports')
@Index('IDX_reports_location_id', ['locationId'])
export class ReportEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_reports' })
  id: string;

  @Column({ name: 'location_id', type: 'uuid' })
  locationId: string;

  @ManyToOne(() => LocationEntity, (location) => location.reports, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'location_id', foreignKeyConstraintName: 'FK_reports_location' })
  location: LocationEntity;

  @Column({ type: 'real' })
  temperature: number;

  @Column({ type: 'smallint' })
  humidity: number;

  @Column({ name: 'wind_speed', type: 'real' })
  windSpeed: number;

  @Column({ name: 'weather_code', type: 'smallint' })
  weatherCode: number;

  @Column({ type: 'text' })
  text: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
