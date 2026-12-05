import { selectExhibitions, type Exhibition, type ExhibitionListQuery } from '@nest-vue/shared';
import { Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';

import { CatalogStore, CatalogUnavailableError } from '../catalog/catalog.store';

@Injectable()
export class ExhibitionsService {
  constructor(private readonly catalog: CatalogStore) {}

  async list(query: ExhibitionListQuery): Promise<Exhibition[]> {
    return selectExhibitions(await this.load(), query, seoulToday());
  }

  async findOne(id: string): Promise<Exhibition> {
    const found = selectExhibitions(await this.load(), {}, seoulToday()).find(
      (row) => row.id === id,
    );
    if (!found) {
      throw new NotFoundException(`Exhibition ${id} not found`);
    }
    return found;
  }

  private async load(): Promise<Exhibition[]> {
    try {
      return await this.catalog.exhibitions();
    } catch (error) {
      if (error instanceof CatalogUnavailableError) {
        throw new ServiceUnavailableException(error.message);
      }
      throw error;
    }
  }
}

function seoulToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}
