import {
  EXPORT_QUALITY_DEFAULT,
  type ExportFileExtension,
  parseBooleanQueryFlag,
  parseExportQuality,
  parseMetadataFlag,
  type RollExportOptions,
  RollFeedInputError,
  wantsAttachmentDownload
} from './feed.js';
import { readPrintExportQuery } from './print.js';

export function readRollExportOptions(
  searchParams: URLSearchParams,
  format: ExportFileExtension
): RollExportOptions {
  try {
    return {
      format,
      width: searchParams.get('width'),
      print: readPrintExportQuery(searchParams),
      plot: parseBooleanQueryFlag(searchParams.get('plot'), 'plot'),
      includeMetadata: parseMetadataFlag(searchParams.get('metadata'), true),
      quality: parseExportQuality(searchParams.get('quality')),
      prefix: searchParams.get('prefix'),
      disposition: wantsAttachmentDownload(searchParams) ? 'attachment' : 'inline'
    };
  } catch (error) {
    if (error instanceof RollFeedInputError) throw error;
    throw new RollFeedInputError(error instanceof Error ? error.message : 'Invalid export options.');
  }
}

export function defaultInlinePngOptions(searchParams: URLSearchParams): RollExportOptions {
  const options = readRollExportOptions(searchParams, 'png');
  if (!wantsAttachmentDownload(searchParams)) {
    options.disposition = 'inline';
    // Display GETs keep metadata off unless asked — stored bytes stay untouched for `<img>`.
    if (searchParams.get('metadata') === null) {
      options.includeMetadata = false;
    }
  }
  return options;
}

export { EXPORT_QUALITY_DEFAULT };
