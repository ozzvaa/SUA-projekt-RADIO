import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReportEntity } from '../../../../libs/db/entities/report.entity';

@Injectable()
export class ReportRepository {
  constructor(
    @InjectRepository(ReportEntity)
    private readonly reportRepository: Repository<ReportEntity>,
  ) {}

  findByLocationId(locationId: string): Promise<ReportEntity[]> {
    return this.reportRepository.find({ where: { locationId }, order: { createdAt: 'DESC' } });
  }

  findById(id: string): Promise<ReportEntity | null> {
    return this.reportRepository.findOne({ where: { id }, relations: { location: true } });
  }

  create(data: Partial<ReportEntity>): Promise<ReportEntity> {
    return this.reportRepository.save(this.reportRepository.create(data));
  }

  async update(id: string, data: Partial<ReportEntity>): Promise<ReportEntity> {
    await this.reportRepository.update(id, data);
    return this.reportRepository.findOneByOrFail({ id });
  }

  async delete(id: string): Promise<void> {
    await this.reportRepository.delete(id);
  }
}
